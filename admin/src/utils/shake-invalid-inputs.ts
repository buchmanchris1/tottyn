export function shakeInvalidForm(form: HTMLFormElement) {
  requestAnimationFrame(() => shakeInvalidInputs(form.querySelectorAll('[aria-invalid="true"]')));
}

export function shakeInvalidInputs(inputs: Iterable<Element>) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  for (const input of inputs) {
    input.animate(
      [0, -3, 3, -2, 2, 0].map((offset) => ({
        transform: `translateX(${offset}px)`,
      })),
      { duration: 260, easing: "ease-out" },
    );
  }
}
