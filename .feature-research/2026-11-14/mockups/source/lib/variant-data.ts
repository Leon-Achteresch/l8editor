import type { TextVariant } from '../types/variant';
export const exampleVariants: TextVariant[] = [
  {id:'launch-de',locale:'DE',title:'Bewegung beginnt hier.',included:true},
  {id:'launch-en',locale:'EN',title:'Make your next move.',included:true},
  {id:'launch-fr',locale:'FR',title:'Le mouvement commence avec votre prochaine grande idée.',included:true},
  {id:'launch-short',locale:'DE',title:'Einfach loslegen.',included:true},
];
export function variantProblem(variant: TextVariant) {
  if(!variant.title.trim())return 'Text fehlt';
  return variant.title.length>36?'Text prüfen':'';
}
