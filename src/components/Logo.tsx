export const PLATFORM_LOGO_SRC =
  '/assets/aistudio/WhatsApp_Image_2026-12-01_at_2.57.26_PM_c512895c.jpeg';

export function MaterialXLogo({ size = 34 }: { size?: number }) {
  const sizeClass =
    size >= 48 ? 'w-14 h-14 rounded-2xl p-1' : 'w-9 h-9 rounded-xl p-0.5';

  return (
    <div
      className={`shrink-0 bg-white border border-slate-200 overflow-hidden flex items-center justify-center shadow-xs ${sizeClass}`}
    >
      <img
        src={PLATFORM_LOGO_SRC}
        alt="MaterialX Logo"
        className="w-full h-full object-contain"
      />
    </div>
  );
}
