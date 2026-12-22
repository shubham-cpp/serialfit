import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ReactNode } from 'react';
import { Input } from './input';
import { NativeSelect, NativeSelectOption } from './native-select';
import { Textarea } from './textarea';

/** Form fields, always with a label. An error is text that the field points to, not only a colour. */
const meta = { title: 'UI/Fields' } satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

function Labelled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="w-72 space-y-1.5">
      <label htmlFor="field" className="block text-sm font-medium">
        {label}
      </label>
      {children}
    </div>
  );
}

export const Text: Story = {
  render: () => (
    <Labelled label="Serial number">
      <Input id="field" defaultValue="BFB-31000" />
    </Labelled>
  ),
};
export const TextWithAnError: Story = {
  render: () => (
    <Labelled label="Serial number">
      <Input id="field" defaultValue="31" aria-invalid aria-describedby="field-error" />
      <p id="field-error" className="text-xs font-medium text-destructive">
        This serial is too short.
      </p>
    </Labelled>
  ),
};
export const Disabled: Story = {
  render: () => (
    <Labelled label="Serial number">
      <Input id="field" disabled />
    </Labelled>
  ),
};
export const Select: Story = {
  render: () => (
    <Labelled label="Sort by">
      <NativeSelect id="field" className="w-full">
        <NativeSelectOption>Position</NativeSelectOption>
        <NativeSelectOption>Part number</NativeSelectOption>
      </NativeSelect>
    </Labelled>
  ),
};
export const LongText: Story = {
  render: () => (
    <Labelled label="Note (optional)">
      <Textarea id="field" />
    </Labelled>
  ),
};
