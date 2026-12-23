// 札、拠点、オーナー。数字はここだけを直せば全体に効く。
export const SITES = ['referee', 'hospital', 'press', 'police', 'casino', 'port'];
export const PLACE = {
  referee: { name: '審判協会', power: '引き分けが、勝ちになる' },
  hospital: { name: '病院', power: '試合で、相手の力を1下げる' },
  press: { name: '新聞社', power: '日曜に受け取る証拠1枚を、他のオーナーに回す' },
  police: { name: '警察署', power: '捜査官の行き先を決める' },
  casino: { name: '賭場', power: 'もう一方の試合の勝者を当てると、勝点1' },
  port: { name: '港', power: '月曜に6枚引き、1枚捨てる' },
};
// put: 街に出したときの駒 / pow: 試合での力 / ev: 使うと増える証拠 / n: 日曜の山に入る枚数
export const CARD = {
  envelope: { name: '封筒', put: 2, pow: 1, ev: 0, start: 3 },
  training: { name: '練習', put: 1, pow: 3, ev: 0, start: 3 },
  crew: { name: '手下', put: 3, pow: 0, ev: 0, start: 2 },
  photo: { name: '写真', put: 1, pow: null, ev: 0, start: 2, city: 'そこにいる他人の駒を1つ除く', game: '相手の一番強い札を消す' },
  star: { name: '大型補強', put: null, pow: 5, ev: 0, n: 5 },
  whistle: { name: '買われた笛', put: 3, pow: 5, ev: 1, n: 4, game: '審判協会を握っていれば力7' },
  chart: { name: '診断書', put: 2, pow: 2, ev: 1, n: 4, game: '相手の一番高い数字を0にする' },
  mole: { name: '内通者', put: 2, pow: 0, ev: 1, n: 3, game: '相手の一番強い札を、自分の弱い札と入れ替える' },
  crash: { name: '事故', put: 1, pow: 6, ev: 2, n: 3, city: 'そこにいる他人の駒を、すべて除く' },
  kill: { name: '暗殺', put: 5, pow: null, ev: 2, n: 3, city: '握っている者の駒を、すべて除く' },
  accuse: { name: '告発', put: 2, pow: 2, ev: 0, n: 4, game: '相手が汚い札を伏せていれば、証拠2枚を渡す' },
  hush: { name: '口封じ', put: null, pow: 1, ev: 0, n: 4, city: '自分の証拠を1枚消す。この札も消える', free: true },
  scape: { name: '身代わり', put: null, pow: 1, ev: 0, n: 3, city: '自分の証拠1枚を、他のオーナーに渡す', free: true, aim: true },
  lose: { name: '負け筋', put: 1, pow: 0, ev: 1, n: 3, game: '負けると、勝点2' },
  proof: { name: '証拠', put: null, pow: null, ev: 0 },
};
export const CLUB = [
  { name: 'サルディオ', short: 'SAR', color: '#f4c10a', ink: '#141a17' },
  { name: 'モンテクラロ', short: 'MON', color: '#1f6fb2', ink: '#ffffff', nature: 'bold' },
  { name: 'ヴィラ・ネーラ', short: 'VIL', color: '#1b1f1d', ink: '#ffffff', nature: 'careful' },
  { name: 'カステッロ', short: 'CAS', color: '#1f8a6d', ink: '#ffffff', nature: 'sly' },
];
