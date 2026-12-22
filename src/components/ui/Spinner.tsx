export default function Spinner({ label = 'Memuat...' }: { label?: string }) {
  return (
    <div role="status" class="flex flex-col items-center gap-3 py-10">
      <div class="size-8 animate-spin rounded-full border-[3px] border-accent-tint border-t-brand" />
      <p class="text-sm text-tag-gray-fg">{label}</p>
    </div>
  );
}
