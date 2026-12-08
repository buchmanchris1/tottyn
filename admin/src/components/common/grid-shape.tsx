import Image from "next/image";

export default function GridShape() {
  return (
    <>
      <div className="absolute inset-e-1 top-0 -z-1 w-full max-w-62.5 xl:max-w-112.5">
        <Image
          width={450}
          height={254}
          src="/images/grid-01.svg"
          alt=""
          className="h-auto w-full"
          loading="eager"
        />
      </div>
      <div className="absolute inset-s-0 bottom-0 -z-1 w-full max-w-62.5 rotate-180 xl:max-w-112.5">
        <Image
          width={450}
          height={254}
          src="/images/grid-01.svg"
          alt=""
          className="h-auto w-full"
          loading="eager"
        />
      </div>
    </>
  );
}
