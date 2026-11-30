type LogoProps = {
  size?: number;
  className?: string;
};

export function Logo({ size = 32, className = "" }: LogoProps) {
  return (
    <img
      src="/icon.svg"
      width={size}
      height={size}
      alt=""
      draggable={false}
      className={`shrink-0 rounded-[9px] ${className}`}
      style={{ width: size, height: size }}
    />
  );
}
