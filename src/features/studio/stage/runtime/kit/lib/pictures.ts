import type { MediaTexture } from "../types/media-texture";
import * as THREE from "three";
import type { StageMedia } from "../../../types/stage-messages";
import { withDefaults } from "../../scene/lib/names";
import type { PictureOptions, VideoOptions } from "../types/kit";
import type { KitContext } from "../types/kit-context";
import { describe } from "./describe";
import { materials } from "./materials";
import { checkMedia, mediaTexture } from "./media-texture";
import { createMesh } from "./mesh";
import { screenMaterial } from "./screens";
import { flatPanel, slab } from "./shapes";

const DEFAULT_HEIGHT = 3;

const PLAIN = { width: null as number | null, height: null as number | null, radius: 0.08, depth: 0.03 };

export function createPictures(context: KitContext) {
  function build(kind: string, media: MediaTexture, cutOut: boolean, { width, height, radius, depth, name }: Required<PictureOptions>): THREE.Group {
    const ratio = media.width / media.height;
    const tall = height ?? (width ? width / ratio : DEFAULT_HEIGHT);
    const wide = width ?? tall * ratio;
    const group = describe(new THREE.Group(), kind, name);
    const [boxRatio, uvScale] = [wide / tall, new THREE.Vector2(1, 1)];
    if (boxRatio > ratio) uvScale.y = ratio / boxRatio;
    else uvScale.x = boxRatio / ratio;
    media.texture.repeat.copy(uvScale);
    media.texture.offset.set((1 - uvScale.x) / 2, (1 - uvScale.y) / 2);
    if (cutOut) {
      const face = createMesh(flatPanel(wide, tall, radius), new THREE.MeshBasicMaterial({ map: media.texture, transparent: true, alphaTest: 0.02, side: THREE.DoubleSide }));
      group.add(face);
      return group;
    }
    const face = createMesh(flatPanel(wide, tall, radius), screenMaterial(media.texture, { roughness: 0.35 }), { cast: false });
    face.position.z = depth / 2 + 0.002;
    group.add(createMesh(slab(wide, tall, depth, radius, depth / 3), materials.satin({ color: "#f4f4f2", roughness: 0.5 })), face);
    return group;
  }

  return {
    async image(source: StageMedia, options?: PictureOptions): Promise<THREE.Group> {
      const media = checkMedia("kit.image", source, ["image", "svg"]);
      const given = withDefaults("kit.image", { ...PLAIN, depth: 0, name: `Bild ${media.name}` }, options);
      return build("Bild", await mediaTexture(context, media), given.depth <= 0, given);
    },
    async video(source: StageMedia, options?: VideoOptions): Promise<THREE.Group> {
      const media = checkMedia("kit.video", source, ["video"]);
      const { from, speed, loop, ...given } = withDefaults("kit.video", { ...PLAIN, from: 0, speed: 1, loop: false, name: `Video ${media.name}` }, options);
      return build("Video", await mediaTexture(context, media, { from, speed, loop }), false, given);
    },
  };
}
