export function CollectableDot({ className }: { className: string }) {
  return <span aria-hidden className={`absolute h-2 w-2 rounded-full bg-cyan-500 ring-2 ${className}`} />;
}
