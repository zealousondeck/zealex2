export function isValidGiftCardEcode(value: string): boolean {
  const code = value.trim();
  const compactLength = code.replace(/[- ]/g, "").length;
  return (
    /^[A-Za-z0-9]+(?:[- ][A-Za-z0-9]+)*$/.test(code) && compactLength >= 10 && compactLength <= 64
  );
}
