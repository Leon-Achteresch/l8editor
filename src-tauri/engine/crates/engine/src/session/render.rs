use super::{EngineError, Image, ItemId, RenderOpts, Renderer, Result, Session, ThumbnailJob, Tick, Value, commands};

const THUMBNAIL_LIMIT: std::time::Duration = std::time::Duration::from_secs(1);
const ALWAYS_FITS: u64 = 7680 * 4320;
const BYTES_PER_PIXEL: u64 = 24;
const BYTES_PER_IMAGE_PIXEL: u64 = 16;

pub(crate) fn frame_fits(comp: &l8engine_project::Comp, scale: f64) -> Result<()> {
    frame_images_fit(comp, scale, 1)
}

pub(crate) fn frame_images_fit(comp: &l8engine_project::Comp, scale: f64, images: usize) -> Result<()> {
    let (width, height) = l8engine_render::frame_size(comp.width, comp.height, scale);
    size_error(width, height, images as u64, |memory| memory.available).map_or(Ok(()), |error| Err(EngineError::Other(error)))
}

pub(crate) fn export_error(width: u32, height: u32) -> Option<String> {
    size_error(width, height, 1, |memory| memory.total)
}

fn size_error(width: u32, height: u32, images: u64, usable: impl Fn(crate::sysinfo::SysMemory) -> u64) -> Option<String> {
    if (u64::from(width) * u64::from(height)).saturating_mul(images) <= ALWAYS_FITS {
        return None;
    }
    match crate::sysinfo::memory() {
        Some(memory) => memory_shortfall(width, height, images, usable(memory)),
        None => l8engine_project::limits::frame_error(width, height),
    }
}

fn memory_shortfall(width: u32, height: u32, images: u64, usable: u64) -> Option<String> {
    let need = (u64::from(width) * u64::from(height)).saturating_mul(BYTES_PER_PIXEL + BYTES_PER_IMAGE_PIXEL * images);
    let gb = |bytes: u64| bytes as f64 / 1e9;
    (need > usable).then(|| {
        format!(
            "a frame of {width} × {height} px needs about {:.1} GB of memory, and {:.1} GB can be used; render it smaller or close other applications",
            gb(need),
            gb(usable)
        )
    })
}

impl Session {
    /// Render a comp frame with the session's footage + expression hosts.
    pub fn render(&self, comp: ItemId, t: Tick, opts: RenderOpts) -> Image {
        self.renderer(opts).comp_frame(comp, t)
    }

    /// The renderer [`Session::render`] uses: the session's footage, expressions, layer cache and
    /// accelerator, and the render prefs (nested switches, draft shadows) over `opts`.
    pub fn renderer(&self, opts: RenderOpts) -> Renderer<'_> {
        let mut r = Renderer::new(&self.project, self.footage.as_ref(), self.render_opts(opts));
        r.expr = self.expr.as_deref();
        r.cache = Some(&self.layer_cache);
        r.accel = self.accel.as_deref();
        r
    }

    /// `opts` with the render prefs (nested switches, draft shadows), as [`Session::renderer`].
    pub fn render_opts(&self, opts: RenderOpts) -> RenderOpts {
        let deadline = opts.deadline.or(l8engine_render::budget::due());
        RenderOpts { deadline, nested_switches: self.prefs.general.switches_affect_nested_comps, draft_shadows: self.prefs.three_d.realtime_shadows, ..opts }
    }

    /// Whether `effect.cryptomatteAt` with params `p` answers from the kept probe (a few array
    /// reads; `probeOnly` queries answer `pending` until then). Changes nothing: ask it every
    /// frame, and start [`Session::crypto_probe_job`] only when a build will actually run.
    pub fn crypto_probe_ready(&self, p: &Value) -> Result<bool> {
        commands::crypto_probe_ready(self, p)
    }

    /// For the Cryptomatte eyedropper: `None` when `effect.cryptomatteAt` with params `p` answers
    /// from the kept probe, else a job that builds that probe (it may render a precomp's ID pass)
    /// off the UI thread, for the next query to use. Asking for a job supersedes a build in
    /// flight for another probe (it then stores nothing): ask only to run it.
    pub fn crypto_probe_job(&self, p: &Value) -> Result<Option<commands::CryptoProbeJob>> {
        commands::crypto_probe_job(self, p)
    }

    /// Let go of the kept Cryptomatte probe (and its aux channels), and cancel a build in
    /// flight: the eyedropper was disarmed. Edits, footage changes and Open / New do it too.
    pub fn drop_crypto_probe(&self) {
        if let Ok(mut slot) = self.crypto_probe.lock() {
            slot.clear();
        }
    }

    /// Whether a Cryptomatte probe is kept, and how many were built so far (for tests).
    #[doc(hidden)]
    pub fn crypto_probe_stats(&self) -> (bool, u64) {
        self.crypto_probe.lock().map_or((false, 0), |s| (s.kept(), s.builds().1))
    }

    /// How many probe jobs ran so far, built or cancelled before they began (for tests: each
    /// is a thread in the eyedropper).
    #[doc(hidden)]
    pub fn crypto_probe_jobs(&self) -> u64 {
        self.crypto_probe.lock().map_or(0, |s| s.builds().0)
    }

    /// Render a comp frame (comp time `t`) as opaque 8-bit RGBA over the comp background, scaled
    /// so the longest side is at most `max_side` pixels (0 = full size). Returns (width, height, rgba).
    pub fn render_rgba8(&self, comp: ItemId, t: Tick, max_side: u32) -> Result<(u32, u32, Vec<u8>)> {
        let c = self.project.comp(comp).ok_or(EngineError::NoComp)?;
        let long = c.width.max(c.height).max(1) as f64;
        let scale = if max_side == 0 { 1.0 } else { (max_side as f64 / long).min(1.0) };
        frame_fits(c, scale)?;
        let img = self.render_in_time(comp, t, RenderOpts { scale, backend: l8engine_render::Backend::Auto, ..Default::default() })?;
        Ok((img.width, img.height, img.to_rgba8_over(c.background)))
    }

    fn render_in_time(&self, comp: ItemId, t: Tick, opts: RenderOpts) -> Result<Image> {
        let deadline = self.preview_deadline();
        let renderer = self.renderer(RenderOpts { deadline, ..opts });
        l8engine_render::budget::limited(deadline, || {
            let img = renderer.comp_frame(comp, t);
            if renderer.out_of_time() { Err(EngineError::Other("this frame takes too long to draw".into())) } else { Ok(img) }
        })
    }

    /// When a preview frame begun now has to be done, if [`Session::preview_limit`] is set.
    pub fn preview_deadline(&self) -> Option<web_time::Instant> {
        self.preview_limit.map(|limit| web_time::Instant::now() + limit)
    }

    /// A Project panel thumbnail of an item (a comp at `t`, footage at its first frame), longest
    /// side at most `max_side`, as a job that owns everything it reads: frontends run it off the
    /// UI thread (a big comp takes far longer than a frame). `None` for items without pixels.
    pub fn thumbnail_job(&self, item: ItemId, t: Tick, max_side: u32) -> Option<ThumbnailJob> {
        let it = self.project.item(item)?;
        let footage = self.footage.clone();
        match &it.kind {
            l8engine_project::ItemKind::Comp(c) => {
                let (project, expr, cache) = (self.project.clone(), self.expr.clone(), self.layer_cache.clone());
                let long = c.width.max(c.height).max(1) as f64;
                let scale = if max_side == 0 { 1.0 } else { (max_side as f64 / long).min(1.0) };
                let opts = RenderOpts {
                    scale,
                    nested_switches: self.prefs.general.switches_affect_nested_comps,
                    draft_shadows: self.prefs.three_d.realtime_shadows,
                    ..Default::default()
                };
                let bg = c.background;
                let limit = self.preview_limit.map(|limit| limit.min(THUMBNAIL_LIMIT));
                Some(Box::new(move || {
                    let deadline = limit.map(|limit| web_time::Instant::now() + limit);
                    l8engine_render::budget::limited(deadline, || {
                        let mut r = Renderer::new(&project, footage.as_ref(), RenderOpts { deadline, ..opts });
                        r.expr = expr.as_deref();
                        r.cache = Some(&cache);
                        let img = r.comp_frame(item, t);
                        (!r.out_of_time()).then(|| (img.width, img.height, img.to_rgba8_over(bg)))
                    })
                }))
            }
            l8engine_project::ItemKind::Footage(f) if f.has_video => {
                let f = f.clone();
                Some(Box::new(move || {
                    let img = l8engine_render::cineon_frame(footage.frame(item, &f, Tick(0))?, &f);
                    Some(img.thumbnail_rgba8(max_side))
                }))
            }
            _ => None,
        }
    }

    /// [`Session::render_rgba8`], or with `transparent` the frame's own straight alpha (what a
    /// render with RGB + Alpha channels writes) instead of compositing over the background.
    pub fn render_rgba8_alpha(&self, comp: ItemId, t: Tick, max_side: u32, transparent: bool) -> Result<(u32, u32, Vec<u8>)> {
        if !transparent {
            return self.render_rgba8(comp, t, max_side);
        }
        let c = self.project.comp(comp).ok_or(EngineError::NoComp)?;
        let long = c.width.max(c.height).max(1) as f64;
        let scale = if max_side == 0 { 1.0 } else { (max_side as f64 / long).min(1.0) };
        frame_fits(c, scale)?;
        let img = self.render_in_time(comp, t, RenderOpts { scale, backend: l8engine_render::Backend::Auto, ..Default::default() })?;
        Ok((img.width, img.height, img.to_rgba8()))
    }

    /// Make the media layer and the layer cache let go of what they decoded from `footage`'s
    /// files (it keys frames by path, so an overwritten file would keep showing its old pixels).
    pub(crate) fn forget_decoded(&self, footage: &l8engine_project::Footage) {
        for p in std::iter::once(&footage.path).chain(&footage.sequence) {
            self.footage.forget(p);
        }
        self.layer_cache.clear();
        self.drop_crypto_probe();
    }
}

#[cfg(test)]
mod tests {
    use super::memory_shortfall;

    #[test]
    fn a_large_frame_is_refused_while_too_little_memory_is_free() {
        let error = memory_shortfall(16_384, 8_192, 1, 4_000_000_000).unwrap();
        assert!(error.contains("needs about 5.4 GB") && error.contains("4.0 GB can be used"), "{error}");
        assert_eq!(memory_shortfall(16_384, 8_192, 1, 6_000_000_000), None);
        assert!(memory_shortfall(16_384, 8_192, 11, 6_000_000_000).unwrap().contains("needs about 26.8 GB"));
        assert_eq!(memory_shortfall(7_680, 4_320, 1, 4_000_000_000), None);
    }
}
