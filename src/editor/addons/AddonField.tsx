import { ChoiceField } from "./fields/ChoiceField";
import { ColorField } from "./fields/ColorField";
import { FontField } from "./fields/FontField";
import { ListField } from "./fields/ListField";
import { MediaField } from "./fields/MediaField";
import { NumberField } from "./fields/NumberField";
import { PointField } from "./fields/PointField";
import { TextField } from "./fields/TextField";
import { ToggleField } from "./fields/ToggleField";
import type { AddonFieldProps } from "./types/addons";

const FIELDS = {
  text: TextField,
  longText: TextField,
  choice: ChoiceField,
  color: ColorField,
  number: NumberField,
  toggle: ToggleField,
  font: FontField,
  media: MediaField,
  mediaList: MediaField,
  point: PointField,
  list: ListField,
} as const;

export function AddonField(props: AddonFieldProps) {
  const Field = FIELDS[props.field.kind];
  return <Field {...props} />;
}
