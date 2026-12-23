import { AddonField } from "./AddonField";
import type { AddonFieldsProps } from "./types/addons";

export function AddonFields({ fields, values, items, disabled, onChange, onImport }: AddonFieldsProps) {
  return <fieldset className="studio-fields" disabled={disabled}>
    {fields.map((field) => {
      const picture = field.of ? values[field.of] : null;
      return <AddonField key={field.id} field={field} value={values[field.id]} items={items} disabled={disabled} picture={typeof picture === "number" ? picture : null}
        onChange={(value) => onChange(field.id, value)} onImport={onImport} />;
    })}
  </fieldset>;
}
