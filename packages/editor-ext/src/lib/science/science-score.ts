// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Server-Helfer: Chemie-/Physik-Blöcke mit Aufgaben finden und bewerten
 * (Speicherung über /api/cloze/* wie Lückentext und Rechenaufgaben).
 */
import { chemEqTotal, scoreChemEq } from './chemeq-utils';
import { normalizeMoleculeTask, scoreMolecule } from './molecule-utils';
import { physCalcTotal, scorePhysCalc } from './physcalc-utils';
import { circuitTotal, scoreCircuit } from '../circuit/circuit-task';
import { networkTotal, scoreNetwork } from '../network/network-task';
import { scoreWordHunt, wordHuntTotal } from '../wordhunt/wordhunt-utils';

export type ScienceBlockType = 'chemeq' | 'physcalc' | 'molecule' | 'circuit' | 'network' | 'wordhunt';

export const SCIENCE_ID_ATTR: Record<ScienceBlockType, string> = {
  chemeq: 'chemEqId',
  physcalc: 'physId',
  molecule: 'moleculeId',
  circuit: 'circuitId',
  network: 'networkId',
  // Wort-Detektiv nutzt dieselbe Speicherung und Bewertung
  wordhunt: 'wordHuntId',
};

export const isScienceBlockType = (t: unknown): t is ScienceBlockType =>
  t === 'chemeq' || t === 'physcalc' || t === 'molecule' || t === 'circuit' || t === 'network' || t === 'wordhunt';

export function scoreScienceBlock(
  type: ScienceBlockType,
  attrs: any,
  answers: unknown,
  /** Speicherschlüssel (Startwert für Zufallsaufgaben) */
  scopeKey?: string,
): { correct: number; total: number; filled: number; results: boolean[]; /** Wort-Detektiv: falsch markierte Wörter */ wrong?: string[] } {
  if (type === 'chemeq') return scoreChemEq(attrs, answers);
  if (type === 'physcalc') return scorePhysCalc(attrs, answers);
  if (type === 'circuit') return scoreCircuit(attrs, answers);
  if (type === 'network') return scoreNetwork(attrs, answers, scopeKey);
  if (type === 'wordhunt') return scoreWordHunt(attrs, answers);
  return scoreMolecule(attrs, answers);
}

export function scienceBlockTotal(type: ScienceBlockType, attrs: any): number {
  if (type === 'chemeq') return chemEqTotal(attrs);
  if (type === 'physcalc') return physCalcTotal(attrs);
  if (type === 'circuit') return circuitTotal(attrs);
  if (type === 'network') return networkTotal(attrs);
  if (type === 'wordhunt') return wordHuntTotal(attrs);
  return normalizeMoleculeTask(attrs?.task) === 'none' ? 0 : 1;
}
