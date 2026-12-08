export default function BrandedPanel({
  title,
  subtitle,
}: {
  title: string;
  subtitle?: string;
}) {
  return (
    <div className="relative flex aspect-video flex-col items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-blue-900 via-blue-800 to-[#cdaa39] px-6 text-center">
      <img src="/crown.svg" alt="" className="mb-4 h-16 w-auto" />
      <p className="text-xl font-bold text-white">{title}</p>
      {subtitle ? <p className="mt-2 text-sm text-blue-100">{subtitle}</p> : null}
    </div>
  );
}
