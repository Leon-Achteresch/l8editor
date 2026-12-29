use std::cell::{Cell, RefCell};

use boa_engine::context::HostHooks;
use boa_engine::object::FunctionObjectBuilder;
use boa_engine::property::PropertyDescriptor;
use boa_engine::string::JsStrVariant;
use boa_engine::{Context, JsNativeError, JsObject, JsResult, JsString, JsSymbol, JsValue, NativeFunction, js_string};

use crate::runtime::{TIMED_OUT, out_of_time};

pub const MAX_MEMORY: usize = 256 << 20;
pub const TOO_BIG: &str = "Error: expression uses too much memory";
const MAX_BUFFER: u64 = 64 << 20;
const COUNT_TEXTS_FROM: usize = 16 << 20;
const SMALL: usize = 64;
const LIST_ROUNDS: u32 = 3;
const SHORT_TEXT: usize = 1024;
const BYTES_PER_ITEM: usize = 16;
const BYTES_PER_PIECE: usize = 48;
const BYTES_PER_STEP: usize = 64;
const BYTES_PER_JSON_CHARACTER: usize = 8;
const ESTIMATE_BELOW: usize = 1 << 20;
const ITEMS_PER_CHECK: u64 = 4096;
const CHECKED: usize = 4096;

fn place(text: &JsString) -> (usize, usize) {
    let start = match text.as_str().variant() {
        JsStrVariant::Latin1(letters) => letters.as_ptr().addr(),
        JsStrVariant::Utf16(letters) => letters.as_ptr().addr(),
    };
    (start, text.len())
}

struct Texts {
    held: Vec<JsString>,
    length: usize,
    count_at: usize,
}

impl Texts {
    const fn new() -> Texts {
        Texts { held: Vec::new(), length: 0, count_at: COUNT_TEXTS_FROM }
    }

    fn count(&mut self) {
        self.held.sort_unstable_by_key(place);
        self.held.dedup_by_key(|text| place(text));
        self.held.retain(|text| text.refcount() != Some(1));
        self.length = self.held.iter().map(JsString::len).sum();
        self.count_at = self.length.saturating_mul(2).clamp(COUNT_TEXTS_FROM, MAX_MEMORY);
    }

    fn fits(&mut self, length: usize) -> bool {
        if self.length.saturating_add(length) > self.count_at {
            self.count();
        }
        self.length.saturating_add(length) <= MAX_MEMORY
    }
}

thread_local! {
    static LEFT: Cell<usize> = const { Cell::new(MAX_MEMORY) };
    static ROUNDS: Cell<u32> = const { Cell::new(0) };
    static ENDED: Cell<Option<&str>> = const { Cell::new(None) };
    static TEXTS: RefCell<Texts> = const { RefCell::new(Texts::new()) };
    static REPLACED: Cell<usize> = const { Cell::new(0) };
    static JOINING: RefCell<Vec<JsObject>> = const { RefCell::new(Vec::new()) };
}

pub fn refill() {
    LEFT.with(|left| left.set(MAX_MEMORY));
    ROUNDS.with(|rounds| rounds.set(0));
    ENDED.with(|ended| ended.set(None));
    TEXTS.with(|texts| *texts.borrow_mut() = Texts::new());
}

pub fn ended() -> Option<&'static str> {
    ENDED.with(Cell::get)
}

fn error(message: &str) -> boa_engine::JsError {
    JsNativeError::range().with_message(message.trim_start_matches("Error: ").to_string()).into()
}

fn check(fits: bool, size: usize) -> JsResult<()> {
    let late = || (size >= CHECKED && out_of_time()).then_some(TIMED_OUT);
    let end = ended().or((!fits).then_some(TOO_BIG)).or_else(late);
    ENDED.with(|ended| ended.set(end));
    end.map_or(Ok(()), |message| Err(error(message)))
}

fn take_items(count: usize, bytes_each: usize) -> JsResult<()> {
    let bytes = count.saturating_mul(bytes_each);
    if bytes > LEFT.with(Cell::get) && ROUNDS.with(Cell::get) < LIST_ROUNDS && ended().is_none() {
        ROUNDS.with(|rounds| rounds.set(rounds.get() + 1));
        boa_engine::gc::force_collect();
        LEFT.with(|left| left.set(MAX_MEMORY));
    }
    take(bytes)
}

fn take(bytes: usize) -> JsResult<()> {
    let rest = LEFT.with(|left| {
        let rest = left.get().checked_sub(bytes);
        left.set(rest.unwrap_or(0));
        rest
    });
    check(rest.is_some(), bytes)
}

fn room_for_text(length: usize) -> JsResult<()> {
    if length <= SMALL {
        return Ok(());
    }
    check(TEXTS.with(|texts| texts.borrow_mut().fits(length)), length)
}

fn hold(value: JsValue) -> JsValue {
    if let Some(text) = value.as_string().filter(|text| text.len() > SMALL) {
        TEXTS.with(|texts| {
            let mut texts = texts.borrow_mut();
            texts.length = texts.length.saturating_add(text.len());
            texts.held.push(text);
        });
    }
    value
}

fn whole(value: f64) -> usize {
    if value > 0.0 { value as usize } else { 0 }
}

fn text_length(value: &JsValue) -> usize {
    value.as_string().map_or(0, |text| text.len())
}

fn array_length(value: &JsValue, ctx: &mut Context) -> JsResult<usize> {
    match value.as_object().filter(JsObject::is_array) {
        Some(array) => Ok(whole(array.get(js_string!("length"), ctx)?.to_number(ctx)?)),
        None => Ok(0),
    }
}

pub fn native_room(_: &JsValue, args: &[JsValue], ctx: &mut Context) -> JsResult<JsValue> {
    let bytes = args.first().map_or(Ok(0.0), |value| value.to_number(ctx))?;
    take(whole(bytes)).map(|()| JsValue::undefined())
}

pub fn native_join_texts(_: &JsValue, args: &[JsValue], ctx: &mut Context) -> JsResult<JsValue> {
    let [left, right] = args else { return Ok(JsValue::undefined()) };
    room_for_text(text_length(left).saturating_add(text_length(right)))?;
    left.add(right, ctx).map(hold)
}

pub fn native_template(_: &JsValue, args: &[JsValue], ctx: &mut Context) -> JsResult<JsValue> {
    let mut parts = Vec::with_capacity(args.len());
    for part in args {
        parts.push(part.to_string(ctx)?);
    }
    room_for_text(parts.iter().fold(0, |length, part| length.saturating_add(part.len())))?;
    Ok(hold(concat(&parts)))
}

fn concat(parts: &[JsString]) -> JsValue {
    JsString::concat_array(&parts.iter().map(JsString::as_str).collect::<Vec<_>>()).into()
}

#[derive(Clone, Copy)]
enum Cost {
    Joins,
    Repeats,
    Pads,
    Recases,
    Pieces,
    Adds,
    Results,
    Steps,
    Builds,
    Parses,
    Yields,
}

impl Cost {
    fn is_nothing(self, this: &JsValue) -> bool {
        match self {
            Cost::Pieces => this.is_string() && text_length(this) <= SHORT_TEXT,
            Cost::Recases => this.is_string() && text_length(this) <= SMALL,
            _ => false,
        }
    }

    fn before(self, this: &JsValue, args: &[JsValue], ctx: &mut Context) -> JsResult<()> {
        let number = |ctx: &mut Context| args.first().map_or(Ok(0.0), |value| value.to_number(ctx)).map(whole);
        match self {
            Cost::Joins => room_for_text(args.iter().fold(text_length(this), |length, value| length.saturating_add(text_length(value)))),
            Cost::Repeats => room_for_text(text_length(this).saturating_mul(number(ctx)?)),
            Cost::Pads => room_for_text(number(ctx)?),
            Cost::Recases => room_for_text(text_length(this)),
            Cost::Pieces => check(text_length(this).saturating_mul(BYTES_PER_PIECE) <= MAX_MEMORY, SMALL),
            Cost::Adds => {
                let mut items = array_length(this, ctx)?;
                for value in args {
                    items = items.saturating_add(array_length(value, ctx)?);
                }
                take_items(items, BYTES_PER_ITEM)
            }
            Cost::Results => check(true, 0),
            Cost::Steps => take_items(array_length(this, ctx)?, BYTES_PER_STEP),
            Cost::Builds => {
                let items = match args.first().and_then(JsValue::as_object) {
                    Some(source) => whole(source.get(js_string!("length"), ctx)?.as_number().unwrap_or(0.0)),
                    None => args.first().map_or(0, text_length),
                };
                take_items(items, BYTES_PER_STEP)
            }
            Cost::Parses => take(args.first().map_or(0, text_length).saturating_mul(BYTES_PER_JSON_CHARACTER)),
            Cost::Yields => take(BYTES_PER_STEP),
        }
    }

    fn after(self, result: &JsValue, ctx: &mut Context) -> JsResult<()> {
        match self {
            Cost::Joins | Cost::Repeats | Cost::Pads | Cost::Recases => {
                hold(result.clone());
                Ok(())
            }
            Cost::Pieces => take_items(array_length(result, ctx)?, BYTES_PER_PIECE),
            Cost::Results => take_items(array_length(result, ctx)?, BYTES_PER_ITEM),
            _ => Ok(()),
        }
    }
}

const TEXT: &[(&str, Cost)] = &[
    ("concat", Cost::Joins),
    ("repeat", Cost::Repeats),
    ("padStart", Cost::Pads),
    ("padEnd", Cost::Pads),
    ("toUpperCase", Cost::Recases),
    ("toLowerCase", Cost::Recases),
    ("normalize", Cost::Recases),
    ("split", Cost::Pieces),
    ("match", Cost::Pieces),
];
const LISTS: &[(&str, Cost)] = &[
    ("concat", Cost::Adds),
    ("fill", Cost::Adds),
    ("slice", Cost::Results),
    ("splice", Cost::Results),
    ("toSorted", Cost::Results),
    ("toReversed", Cost::Results),
    ("toSpliced", Cost::Results),
    ("with", Cost::Results),
    ("keys", Cost::Steps),
    ("entries", Cost::Steps),
    ("values", Cost::Steps),
];

fn method(name: &str, function: NativeFunction, ctx: &Context) -> PropertyDescriptor {
    let value = FunctionObjectBuilder::new(ctx.realm(), function).name(JsString::from(name)).build();
    PropertyDescriptor::builder().value(value).writable(true).enumerable(false).configurable(true).build()
}

fn limit(holder: &JsObject, name: &str, cost: Cost, ctx: &mut Context) -> JsResult<()> {
    let Some(original) = holder.get(JsString::from(name), ctx)?.as_object() else { return Ok(()) };
    let limited = move |this: &JsValue, args: &[JsValue], original: &JsObject, ctx: &mut Context| {
        if cost.is_nothing(this) {
            return original.call(this, args, ctx);
        }
        cost.before(this, args, ctx)?;
        let result = original.call(this, args, ctx)?;
        cost.after(&result, ctx)?;
        Ok(result)
    };
    let property = method(name, NativeFunction::from_copy_closure_with_captures(limited, original), ctx);
    holder.define_property_or_throw(JsString::from(name), property, ctx).map(|_| ())
}

fn native_join(this: &JsValue, args: &[JsValue], ctx: &mut Context) -> JsResult<JsValue> {
    let separator = match args.first().filter(|value| !value.is_undefined()) {
        Some(value) => value.to_string(ctx)?,
        None => js_string!(","),
    };
    join(this, &separator, |item, ctx| item.to_string(ctx), ctx)
}

fn native_local_text(this: &JsValue, _: &[JsValue], ctx: &mut Context) -> JsResult<JsValue> {
    let local = |item: &JsValue, ctx: &mut Context| {
        let convert = item.to_object(ctx)?.get(js_string!("toLocaleString"), ctx)?;
        let convert = convert.as_object().ok_or_else(|| JsNativeError::typ().with_message("toLocaleString is not a function"))?;
        convert.call(item, &[], ctx)?.to_string(ctx)
    };
    join(this, &js_string!(", "), local, ctx)
}

fn join(this: &JsValue, separator: &JsString, text_of: impl Fn(&JsValue, &mut Context) -> JsResult<JsString>, ctx: &mut Context) -> JsResult<JsValue> {
    let list = this.to_object(ctx)?;
    if JOINING.with(|joining| joining.borrow().iter().any(|outer| JsObject::equals(outer, &list))) {
        return Ok(js_string!().into());
    }
    JOINING.with(|joining| joining.borrow_mut().push(list.clone()));
    let parts = joined_parts(&list, separator, text_of, ctx);
    JOINING.with(|joining| joining.borrow_mut().pop());
    Ok(hold(concat(&parts?)))
}

fn joined_parts(
    list: &JsObject,
    separator: &JsString,
    text_of: impl Fn(&JsValue, &mut Context) -> JsResult<JsString>,
    ctx: &mut Context,
) -> JsResult<Vec<JsString>> {
    let items = list.get(js_string!("length"), ctx)?.to_length(ctx)?;
    take(whole(items as f64))?;
    let mut length = whole(items as f64).saturating_mul(separator.len());
    room_for_text(length)?;
    let mut parts = Vec::new();
    for index in 0..items {
        if index > 0 {
            parts.push(separator.clone());
        }
        let item = list.get(index, ctx)?;
        if !item.is_null_or_undefined() {
            let text = text_of(&item, ctx)?;
            length = length.saturating_add(text.len());
            parts.push(text);
        }
        if index % ITEMS_PER_CHECK == ITEMS_PER_CHECK - 1 {
            room_for_text(length)?;
        }
    }
    room_for_text(length)?;
    Ok(parts)
}

fn replaced_length(whole: &JsString, pattern: &JsValue, by: &JsString, replace: &JsObject, ctx: &mut Context) -> JsResult<usize> {
    let marks = by.iter().filter(|unit| *unit == u16::from(b'$')).count();
    let most = (whole.len() + 1).saturating_mul(marks.saturating_mul(whole.len()).saturating_add(by.len()));
    if most <= ESTIMATE_BELOW {
        return Ok(0);
    }
    let units = by.to_vec();
    let around = units.windows(2).any(|pair| pair[0] == u16::from(b'$') && [u16::from(b'`'), u16::from(b'\'')].contains(&pair[1]));
    let (fixed, everything) = (by.len(), if around { whole.len() } else { 0 });
    let count = move |_: &JsValue, parts: &[JsValue], _: &mut Context| {
        let longest = parts.iter().take_while(|part| !part.is_number()).map(text_length).max().unwrap_or(0);
        let length = longest.max(everything).saturating_mul(marks).saturating_add(fixed);
        REPLACED.with(|total| total.set(total.get().saturating_add(length)));
        Ok(js_string!().into())
    };
    REPLACED.with(|total| total.set(0));
    let count = NativeFunction::from_copy_closure(count).to_js_function(ctx.realm());
    replace.call(&whole.clone().into(), &[pattern.clone(), count.into()], ctx)?;
    Ok(REPLACED.with(Cell::get))
}

fn native_replace(this: &JsValue, args: &[JsValue], replace: &JsObject, ctx: &mut Context) -> JsResult<JsValue> {
    let pattern = args.first().cloned().unwrap_or_default();
    let by = args.get(1).cloned().unwrap_or_default();
    room_for_text(text_length(this))?;
    let by = match by.as_object().filter(JsObject::is_callable) {
        Some(function) => {
            let piece = |_: &JsValue, parts: &[JsValue], function: &JsObject, ctx: &mut Context| {
                let piece = function.call(&JsValue::undefined(), parts, ctx)?.to_string(ctx)?;
                take(piece.len())?;
                Ok(piece.into())
            };
            NativeFunction::from_copy_closure_with_captures(piece, function).to_js_function(ctx.realm()).into()
        }
        None => {
            let by = by.to_string(ctx)?;
            if let Some(whole) = this.as_string() {
                room_for_text(replaced_length(&whole, &pattern, &by, replace, ctx)?)?;
            }
            by.into()
        }
    };
    replace.call(this, &[pattern, by], ctx).map(hold)
}

struct Hooks;

impl HostHooks for Hooks {
    fn max_buffer_size(&self, _: &mut Context) -> u64 {
        MAX_BUFFER
    }
}

pub fn context() -> Result<Context, String> {
    let mut ctx = Context::builder().host_hooks(std::rc::Rc::new(Hooks)).build().map_err(|error| error.to_string())?;
    install(&mut ctx).map_err(|error| error.to_string())?;
    Ok(ctx)
}

fn install(ctx: &mut Context) -> JsResult<()> {
    let constructors = ctx.intrinsics().constructors();
    let (text, lists) = (constructors.string().prototype(), constructors.array().prototype());
    let functions = constructors.function().prototype();
    for (name, cost) in TEXT {
        limit(&text, name, *cost, ctx)?;
    }
    for (name, cost) in LISTS {
        limit(&lists, name, *cost, ctx)?;
    }
    for name in ["replace", "replaceAll"] {
        if let Some(original) = text.get(JsString::from(name), ctx)?.as_object() {
            let property = method(name, NativeFunction::from_copy_closure_with_captures(native_replace, original), ctx);
            text.define_property_or_throw(JsString::from(name), property, ctx)?;
        }
    }
    limit(&functions, "apply", Cost::Adds, ctx)?;
    let values = lists.get(js_string!("values"), ctx)?;
    let iterate = PropertyDescriptor::builder().value(values).writable(true).enumerable(false).configurable(true);
    lists.define_property_or_throw(JsSymbol::iterator(), iterate, ctx)?;
    for (name, function) in [("join", NativeFunction::from_fn_ptr(native_join)), ("toLocaleString", NativeFunction::from_fn_ptr(native_local_text))] {
        let property = method(name, function, ctx);
        lists.define_property_or_throw(JsString::from(name), property, ctx)?;
    }
    let global = ctx.global_object();
    if let Some(json) = global.get(js_string!("JSON"), ctx)?.as_object() {
        limit(&json, "parse", Cost::Parses, ctx)?;
    }
    if let Some(texts) = global.get(js_string!("String"), ctx)?.as_object() {
        limit(&texts, "raw", Cost::Joins, ctx)?;
    }
    if let Some(array) = global.get(js_string!("Array"), ctx)?.as_object() {
        limit(&array, "from", Cost::Builds, ctx)?;
    }
    let generators = ctx.eval(boa_engine::Source::from_bytes("Object.getPrototypeOf(Object.getPrototypeOf((function* () {})()))"))?;
    if let Some(generators) = generators.as_object() {
        limit(&generators, "next", Cost::Yields, ctx)?;
    }
    Ok(())
}
