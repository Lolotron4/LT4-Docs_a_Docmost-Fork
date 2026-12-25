// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Karten für "Weltenreich": eigene Fantasie-Welten aus Sechsecken.
//
// Neue Karte: jeder Buchstabe (a–z, dann A–Z) ist ein Sechseck des Gebiets, ungerade Zeilen sind um
// ein halbes Feld versetzt. Dazu Namen, Regionen und Seewege, danach in conquest.ts/catalog.ts eintragen.
export interface Region {
  name: string;
  lands: number[];
  bonus: number;
}
export interface World {
  lands: string[];
  regions: Region[];
  sea: number[][];
  hexes: number[][];
  borders: number[][];
}
const numberOf = (c: string) => (c >= 'a' ? c.charCodeAt(0) - 97 : c.charCodeAt(0) - 65 + 26);

function world(map: string[], lands: string[], regions: Region[], sea: number[][]): World {
  const hexes = map.flatMap((row, y) => [...row].flatMap((c, x) => (c === '.' ? [] : [[x, y, numberOf(c)]])));
  const landAt = new Map(hexes.map(([x, y, l]) => [x + ',' + y, l]));
  const borders = lands.map(() => new Set<number>());
  for (const [x, y, l] of hexes) {
    const o = y % 2 ? [[1, 0], [0, 1], [1, 1]] : [[1, 0], [-1, 1], [0, 1]];
    for (const [dx, dy] of o) {
      const other = landAt.get(x + dx + ',' + (y + dy));
      if (other !== undefined && other !== l) borders[l].add(other), borders[other].add(l);
    }
  }
  for (const [a, b] of sea) borders[a].add(b), borders[b].add(a);
  return { lands, regions, sea, hexes, borders: borders.map((b) => [...b]) };
}

export const WORLDS: Record<string, World> = {
  classic: world(
    [
      'aaabb...ooopp.....',
      'aaabbb..oooppp....',
      '.ccbbd..ooqqpp.rr.',
      '.cccdd...qqqqrrrr.',
      '...cdd....qq.srrtt',
      '.ee.......ss.ssttt',
      'eeeff..jj.sss..tt.',
      'eeffff.jjkkk..uu..',
      '.gghff.jlkkk.uuuvv',
      '.ggghh..lllmm..wvv',
      '..gghh..llmmm.wwwv',
      '...gi....nnmm..xww',
      '..iii....nnn..xxx.',
      '..ii......n...xx..',
    ],
    [
      'Norvik', 'Skarn', 'Ulfheim', 'Tarn', 'Westra', 'Corvo', 'Almera', 'Duneth', 'Palos', 'Midra', 'Kelm', 'Loria',
      'Marn', 'Sunda', 'Volgar', 'Ishra', 'Tamur', 'Keshan', 'Orlan', 'Yara', 'Koru', 'Vanua', 'Tikal', 'Nalo',
    ],
    [
      { name: 'Frostland', lands: [0, 1, 2, 3], bonus: 3 },
      { name: 'Westlande', lands: [4, 5, 6, 7, 8], bonus: 3 },
      { name: 'Mittelsee', lands: [9, 10, 11, 12, 13], bonus: 4 },
      { name: 'Ostlande', lands: [14, 15, 16, 17, 18, 19], bonus: 5 },
      { name: 'Korallen', lands: [20, 21, 22, 23], bonus: 2 },
    ],
    [[3, 14], [2, 4], [5, 9], [8, 13], [19, 20], [12, 20], [13, 23]],
  ),
  islands: world(
    [
      '.daac....gffee....',
      'ddaacc..ggfeeii...',
      'ddbbc....gfhhii.k.',
      '.bbb..q...hhh..kkk',
      '.....pqqo.....mmkj',
      '.s...pqoon...mmljj',
      'sss..ppoonn...mllj',
      'ssvv..rrnn.....ll.',
      'uuvvv..rr..xx.....',
      'uutt......xxwwA...',
      '.utt.DDD.zzzwwAA..',
      '..t.BDDCC.zzyyAA..',
      '...BBBDCCC..yyy...',
      '....BBCC..........',
    ],
    [
      'Ostnia', 'Grauost', 'Ostfeld', 'Grauvik', 'Falfeld', 'Perrast', 'Dunost', 'Jorthal', 'Cornia', 'Brenmar',
      'Torburg', 'Ostrast', 'Tordor', 'Drimfeld', 'Cormar', 'Barvik', 'Lindmond', 'Zanost', 'Karost', 'Selvik',
      'Quinmond', 'Ulria', 'Perdor', 'Valheim', 'Ostlia', 'Nornia', 'Wenlia', 'Karmond', 'Quinria', 'Alheim',
    ],
    [
      { name: 'Nebelinsel', lands: [0, 1, 2, 3], bonus: 2 },
      { name: 'Vulkanrücken', lands: [4, 5, 6, 7, 8], bonus: 3 },
      { name: 'Muschelbank', lands: [9, 10, 11, 12], bonus: 3 },
      { name: 'Herzinsel', lands: [13, 14, 15, 16, 17], bonus: 4 },
      { name: 'Palmenküste', lands: [18, 19, 20, 21], bonus: 3 },
      { name: 'Korsarenbucht', lands: [22, 23, 24, 25, 26], bonus: 3 },
      { name: 'Schildkrötenatoll', lands: [27, 28, 29], bonus: 2 },
    ],
    [[8, 10], [7, 12], [1, 15], [15, 21], [13, 23], [1, 18], [7, 13], [6, 14], [2, 16], [11, 26], [12, 23], [2, 6], [12, 13]],
  ),
  continent: world(
    [
      '...aaaeebb..jjiiff....',
      '.daaaaeebb.jjiiiffhh..',
      'dddccceebbmjjjiigffhh.',
      '.ddcccemmmqqqggggfhhh.',
      '.wwvvppppmlqqkkggxxCB.',
      'wwvvvspoplllkkkxxxCCBB',
      'wwrrvssooolnnnAAAxCCCB',
      'rrrrsssoo...nnAAzzzyBB',
      '.tttuuuDD...LLLAzzzyy.',
      '.ttuuFFDDD.ILLLJJyyy..',
      '..tGFFFFDDIIIMMJJJOO..',
      '..GGGFFHEDIIMMMJJOOOP.',
      '...GGGHHEEEIMKKKNNOPPP',
      '....GHHHEE..KKK.NNNPP.',
      '......HHE........NNP..',
    ],
    [
      'Selwyn', 'Marwyn', 'Grauria', 'Marheim', 'Aldor', 'Gorvik', 'Sternmar', 'Perburg', 'Wenburg', 'Norheim',
      'Zanlia', 'Karheim', 'Jorstein', 'Aleen', 'Zanwyn', 'Elmond', 'Wenwyn', 'Almar', 'Ostuna', 'Falnia', 'Gorost',
      'Quinvik', 'Yorthal', 'Norburg', 'Dunburg', 'Norvik', 'Allia', 'Linddor', 'Gorrast', 'Barthal', 'Ildor',
      'Zanstein', 'Drimria', 'Corheim', 'Gormond', 'Algard', 'Lunost', 'Eluna', 'Drimthal', 'Grauburg', 'Falthal',
      'Jormond',
    ],
    [
      { name: 'Eiskamm', lands: [0, 1, 2, 3, 4], bonus: 4 },
      { name: 'Birkenland', lands: [5, 6, 7, 8, 9], bonus: 4 },
      { name: 'Goldene Mitte', lands: [10, 11, 12, 13, 14, 15, 16], bonus: 5 },
      { name: 'Weinküste', lands: [17, 18, 19, 20, 21, 22], bonus: 5 },
      { name: 'Steppenmeer', lands: [23, 24, 25, 26, 27, 28], bonus: 5 },
      { name: 'Rotfels', lands: [29, 30, 31, 32, 33], bonus: 4 },
      { name: 'Seenplatte', lands: [34, 35, 36, 37, 38], bonus: 4 },
      { name: 'Dschungelkap', lands: [39, 40, 41], bonus: 2 },
    ],
    [],
  ),
  valley: world(
    [
      '..aabbb.fff.',
      '.caabbddffgg',
      'cccaabddeegg',
      'cccaiiieeeg.',
      '.jjkkiimooo.',
      'jjkkkimmooll',
      '.jjhhhmmmoll',
      '..hhh.nnnll.',
      '.......nnn..',
    ],
    [
      'Drimmond', 'Yorvik', 'Gorburg', 'Linduna', 'Torheim', 'Normar', 'Dunwyn', 'Barfeld', 'Ilmond', 'Yorburg',
      'Ileen', 'Drimuna', 'Jorfeld', 'Falheim', 'Pernia',
    ],
    [
      { name: 'Almwiesen', lands: [0, 1, 2], bonus: 2 },
      { name: 'Tannenhang', lands: [3, 4, 5, 6], bonus: 3 },
      { name: 'Mühlgrund', lands: [7, 8, 9, 10], bonus: 3 },
      { name: 'Weinberge', lands: [11, 12, 13, 14], bonus: 2 },
    ],
    [],
  ),
  ring: world(
    [
      '.....accbbbddd.....',
      '...aaaccbbdddfff...',
      '..wwaacccbbdggfffe.',
      '.wwxxx.....gggffeee',
      'vwwxxx......gghhhee',
      'vvwux....z...hhhhee',
      'vvvuuu.yyyzz..iiiil',
      'vvuuu..yyzzz.jiiill',
      'qqqttt..yyz..jjiill',
      'qqqttt......jjjklll',
      '.qsssrr.....jjjkkl.',
      '..ssrrrooomnnkkkk..',
      '...ssrppoommnnkk...',
      '.....pppommmnn.....',
    ],
    [
      'Ulheim', 'Ilvik', 'Sternvik', 'Yordor', 'Corlia', 'Norost', 'Halmar', 'Barrast', 'Jorgard', 'Quinthal',
      'Corgard', 'Elost', 'Karfeld', 'Selthal', 'Selmar', 'Sterndor', 'Pergard', 'Wenria', 'Bardor', 'Perheim',
      'Yorria', 'Karthal', 'Lunmar', 'Lindthal', 'Lunheim', 'Valuna',
    ],
    [
      { name: 'Nordbogen', lands: [0, 1, 2, 3], bonus: 3 },
      { name: 'Morgenrand', lands: [4, 5, 6, 7], bonus: 3 },
      { name: 'Salzbogen', lands: [8, 9, 10, 11], bonus: 3 },
      { name: 'Südbogen', lands: [12, 13, 14, 15], bonus: 3 },
      { name: 'Moorbogen', lands: [16, 17, 18, 19], bonus: 3 },
      { name: 'Abendrand', lands: [20, 21, 22, 23], bonus: 3 },
      { name: 'Ringmitte', lands: [24, 25], bonus: 2 },
    ],
    [[9, 25], [20, 24]],
  ),
};
