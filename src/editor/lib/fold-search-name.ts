export function foldSearchName(value: string) {
  return value.normalize("NFD").replace(/(\p{Script=Latin})\p{M}+/gu, "$1").toLowerCase().replaceAll("ß", "ss");
}
