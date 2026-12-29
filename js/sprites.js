// 도트 그림: 줄은 '/'로 나누고 '.'은 투명. 색표는 'a#rrggbb,b#rrggbb'.
export const LIB = {
  cat: { name: '고양이', act: 'wander', y: 176, pal: 'a#e8a04c,b#c97b2c,k#1c2944,p#f2b8b0,w#fff4e2', px: 'a..a......../aaaa.......b/akak......bb/aaaa......b./wpwaaaaaaab./.aaabababaa./..aaaaaaaaa./..awwwwaaa../..a.a..a.a../..w.w..w.w..' },
  dog: { name: '강아지', act: 'wander', y: 184, pal: 'a#f3e3c6,b#a86f3d,k#1c2944,p#e98aa4', px: 'bb.bb......../baaab......b./akaka.....aa./aaaaa....aa../aakaaaaaaaa../.ppaaabbaaa../...aaabbaaa../...aaaaaaaa../...aa....aa../...bb....bb..' },
  rabbit: { name: '토끼', act: 'wander', y: 188, pal: 'a#ffffff,p#f2b8b0,k#1c2944,g#dfe7f3', px: '.a..a...../.p..p...../.p..p...../.aaaa...../.akak...../.aapaaaa../..aaaaaaaa/..aaaaaaag/..aaaaaaa./..gg..gg..' },
  tree: { name: '트리', act: 'still', s: 2, x: 30, y: 172, pal: 'g#2f8a57,d#226b43,y#f7d34a,r#d8344f,b#5ab0e8,t#7a4a2c', px: '........y......../.......yyy......./........y......../.......ggg......./......ggrgg....../.....gbggggg...../......ddggd....../.....gggggyg...../....grgggggggg.../...dggggbgggggd../.....gggggggg..../....gygggggrgg.../...ggggggggggggg./..gbgggrggggygggg/.ddgggggggbgggggd/.......ttt......./.......ttt......./......ttttt......' },
  cake: { name: '케이크', act: 'still', x: 180, y: 161, pal: 'f#f7b13c,w#ffffff,p#f49ab3,b#d9c08c,r#d8344f', px: '...f...f.../...w...w.../..rwwrwwr../.wwwwwwwww./.pwpwwpwpp./.ppppppppp./.bbbbbbbbb./wwwwwwwwwww' },
  balloon: { name: '풍선', act: 'sway', s: 2, x: 150, y: 112, pal: 'r#e8476a,y#f7c948,b#5ab0e8,w#ffffff,s#8a94a8', px: '...yyy.......... /..ywyyy..rrr..../..yyyyy.rwrrr.../bbbyyy..rrrrr.../bwbbby..rrrrr..../bbbbb....rrr...../bbbbb.....s....../.bbb.....s......./..s..s..s......../..s..s.s........./...s.ss........../....ss.........../....s............/....s............/....s............'.replace(/ /g, '') },
  flower: { name: '꽃', act: 'sway', x: 214, y: 176, pal: 'p#f07a9c,y#f7d34a,g#3f9a5c,v#7fc4e8,u#5aa6d0,w#ffffff', px: '..p...y.../.pyp.ypy../..p...y.w./..g.p.gwyw/..gpypg.w./...gpg.g../...ggggg../..vvvvvvv./..vuvvvuv./...vvvvv../...vvvvv..' },
  guitar: { name: '기타', act: 'still', x: 122, y: 122, pal: 'a#d08a3c,b#8a5636,k#1c2944,w#f3f0e6', px: '...kk../...kk../...bb../...bb../...bb../...bb../...bb../..abba./.aabbaa/.aabbaa/..abba./.aakkaa/aaakkaaa/aaawwaaa/aaaaaaaa/.aaaaaa.' },
  bear: { name: '곰인형', act: 'still', x: 250, y: 150, pal: 'a#b07a48,b#e4c394,k#1c2944,r#d8344f', px: '.aa....aa./.aaaaaaaa./.aakaakaa./.aabbbbaa./.aabkkbaa./..aabbaa../..rrrrrr../.aaarraaa./aaabbbbaaa/a.abbbba.a/..abbbba../.aaaaaaaa./.bbb..bbb.' },
  ball: { name: '공', act: 'bob', x: 226, y: 186, pal: 'w#ffffff,k#1c2944,g#dfe3ea', px: '..www../.wwkww./wwkkkww/wkwkwkw/wwwwwww/.wkgkw./..www..' },
};
export function parse(it) {
  const pal = {};
  for (const m of String(it.pal || '').matchAll(/([a-zA-Z0-9])(#[0-9a-fA-F]{6})/g)) pal[m[1]] = m[2];
  const rows = String(it.px || '').split('/').slice(0, 48), w = Math.min(64, Math.max(1, ...rows.map(r => r.length)));
  const cv = document.createElement('canvas'); cv.width = w; cv.height = Math.max(1, rows.length);
  const g = cv.getContext('2d');
  rows.forEach((r, y) => { for (let x = 0; x < r.length && x < w; x++) if (pal[r[x]]) { g.fillStyle = pal[r[x]]; g.fillRect(x, y, 1, 1); } });
  return cv;
}
