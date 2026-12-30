import type * as THREE from "three";
import type { StageMedia } from "../../../types/stage-messages";
import type { Kit } from "../../kit/types/kit";
import type { motion } from "../../motion/motion";
import type { AuthorStage } from "../../stage/types/author-stage";

export type SceneUpdate = (time: number) => void;

export interface SceneArguments {
  THREE: typeof THREE;
  stage: AuthorStage;
  kit: Kit;
  motion: typeof motion;
  media: Record<string, StageMedia>;
  width: number;
  height: number;
  fps: number;
  duration: number;
}

export type SceneFunction = (args: SceneArguments) => unknown;
