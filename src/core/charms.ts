export type CharmId =
  | 'ember'
  | 'shortFuse'
  | 'chain'
  | 'cross'
  | 'mono'
  | 'piggy'
  | 'greed'
  | 'powder'
  | 'sweeper'
  | 'edge'
  | 'streak'
  | 'bigPiece'
  | 'mason'
  | 'cleanSlate';

export interface CharmDef {
  id: CharmId;
  name: string;
  desc: string;
  price: number;
  icon: string; // short glyph drawn on the badge
  color: number; // badge colour
}

export const CHARMS: Record<CharmId, CharmDef> = {
  ember: { id: 'ember', name: '불씨', desc: '폭탄이 터질 때마다 이번 판 내내 배수 +1 (계속 쌓임)', price: 6, icon: '火', color: 0xff7a3d },
  shortFuse: { id: 'shortFuse', name: '짧은 도화선', desc: '폭탄이 2턴 빨리 터지지만, 터지면 배수 ×3 (원래 ×2)', price: 6, icon: '⚡', color: 0xffc23d },
  chain: { id: 'chain', name: '연쇄 반응', desc: '폭발 범위 안의 다른 폭탄도 같이 터짐', price: 7, icon: '∞', color: 0xff4d6d },
  cross: { id: 'cross', name: '십자', desc: '가로줄과 세로줄을 한 번에 지우면 배수 ×2', price: 6, icon: '✚', color: 0x5ad1ff },
  mono: { id: 'mono', name: '한 색깔', desc: '지운 줄이 전부 같은 색이면 그 줄마다 배수 ×1.5', price: 5, icon: '◆', color: 0xb98cff },
  piggy: { id: 'piggy', name: '저금통', desc: '라운드를 일찍 끝내면 남은 조각 하나당 다음 라운드 배수 +0.5', price: 5, icon: '$', color: 0xffd76a },
  greed: { id: 'greed', name: '탐욕', desc: '항상 배수 ×2, 대신 라운드마다 조각 묶음 1번 줄어듦', price: 7, icon: '×2', color: 0xffe14d },
  powder: { id: 'powder', name: '화약고', desc: '폭탄 조각이 두 배로 자주 나옴', price: 4, icon: '●', color: 0x9b9b9b },
  sweeper: { id: 'sweeper', name: '청소부', desc: '지운 칸 하나당 칩 +5', price: 4, icon: '≡', color: 0x7fe08a },
  edge: { id: 'edge', name: '가장자리', desc: '판 가장자리 칸을 지우면 칸당 칩 +12', price: 4, icon: '□', color: 0x6fb3ff },
  streak: { id: 'streak', name: '연속 콤보', desc: '연속으로 지울 때 붙는 배수가 두 배', price: 5, icon: '»', color: 0xff8ad8 },
  bigPiece: { id: 'bigPiece', name: '큰 조각', desc: '5칸 이상 조각으로 줄을 지우면 배수 +3', price: 4, icon: '▣', color: 0x7ad3c0 },
  mason: { id: 'mason', name: '석공', desc: '돌 칸을 지우면 칸당 칩 +30, 배수 +0.5', price: 5, icon: '▲', color: 0xc8b49a },
  cleanSlate: { id: 'cleanSlate', name: '빈 판', desc: '지우고 나서 판이 텅 비면 배수 ×4', price: 5, icon: '○', color: 0xffffff },
};

export const CHARM_IDS = Object.keys(CHARMS) as CharmId[];
export const MAX_CHARMS = 5;
