import * as SliderPrimitive from '@radix-ui/react-slider'
export function Slider({
  value,
  onValueChange,
  min,
  max,
  step,
  label,
}: {
  value: number
  onValueChange: (value: number) => void
  min: number
  max: number
  step: number
  label: string
}) {
  return (
    <SliderPrimitive.Root
      className="slider"
      min={min}
      max={max}
      step={step}
      value={[value]}
      onValueChange={(v) => onValueChange(v[0])}
    >
      <SliderPrimitive.Track className="slider-track">
        <SliderPrimitive.Range className="slider-range" />
      </SliderPrimitive.Track>
      <SliderPrimitive.Thumb className="slider-thumb" aria-label={label} />
    </SliderPrimitive.Root>
  )
}
