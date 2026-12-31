// 게임: 곱셈 달리기, 카드 짝 맞추기, 번개 손. 최고 기록은 이 기기에만 저장
import { el, message } from '../ui.js';

export const title = '게임';

const best = {
  get: (key) => {
    try {
      return Number(localStorage.getItem(`best-${key}`)) || 0;
    } catch {
      return 0;
    }
  },
  set: (key, value) => {
    try {
      localStorage.setItem(`best-${key}`, String(value));
    } catch {
      // 저장이 안 되면 무시
    }
  },
};
const random = (n) => Math.floor(Math.random() * n);

// 30초 동안 곱셈 많이 맞히기
function mathGame(box) {
  const start = el('button', { type: 'button', class: 'big' }, '시작');
  box.replaceChildren(el('p', {}, '30초 동안 곱셈 문제를 최대한 많이 맞혀요.'), el('p', { class: 'row-meta' }, `내 최고 기록: ${best.get('math')}개`), start);
  start.addEventListener('click', () => {
    let score = 0;
    let answer = 0;
    let left = 30;
    const info = el('p', { class: 'row-meta' });
    const question = el('p', { class: 'game-big' });
    const input = el('input', { inputmode: 'numeric', autocomplete: 'off', 'aria-label': '답' });
    const form = el('form', { class: 'talk-form' }, input, el('button', { type: 'submit' }, '확인'));
    const show = () => (info.textContent = `남은 시간 ${left}초 · 맞힌 수 ${score}`);
    const next = () => {
      const a = 2 + random(18);
      const b = 2 + random(8);
      answer = a * b;
      question.textContent = `${a} × ${b}`;
      input.value = '';
      show();
    };
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (Number(input.value) === answer) {
        score += 1;
        next();
      } else input.select();
    });
    box.replaceChildren(info, question, form);
    next();
    input.focus();
    const timer = setInterval(() => {
      left -= 1;
      show();
      if (left > 0 && box.contains(form)) return;
      clearInterval(timer);
      if (!box.contains(form)) return;
      if (score > best.get('math')) best.set('math', score);
      const again = el('button', { type: 'button', class: 'big', onclick: () => mathGame(box) }, '다시 하기');
      box.replaceChildren(el('p', { class: 'game-big' }, `${score}개`), message(`최고 기록: ${best.get('math')}개`, 'ok'), again);
    }, 1000);
  });
}

// 같은 낱말 카드 두 장 찾기
function cardGame(box) {
  const words = ['하늘', '바다', '나무', '구름', '별빛', '연필', '우산', '사과'];
  const deck = [...words, ...words].map((word) => [Math.random(), word]).sort((a, b) => a[0] - b[0]).map((pair) => pair[1]);
  const info = el('p', { class: 'row-meta' });
  let open = [];
  let turns = 0;
  let found = 0;
  const show = () => (info.textContent = `뒤집은 횟수 ${turns} · 최고 기록 ${best.get('card') || '-'}`);
  const cards = deck.map((word) => {
    const card = el('button', { type: 'button', class: 'game-card', 'aria-label': '뒤집힌 카드' }, '?');
    card.addEventListener('click', () => {
      if (open.length === 2 || card.disabled) return;
      card.textContent = word;
      card.disabled = true;
      card.removeAttribute('aria-label');
      open.push({ card, word });
      if (open.length < 2) return;
      turns += 1;
      if (open[0].word === open[1].word) {
        found += 1;
        open = [];
        if (found === words.length) {
          if (!best.get('card') || turns < best.get('card')) best.set('card', turns);
          box.append(message(`모두 찾았어요! ${turns}번 만에 성공`, 'ok'), el('button', { type: 'button', onclick: () => cardGame(box) }, '다시 하기'));
        }
        show();
        return;
      }
      show();
      setTimeout(() => {
        for (const { card: c } of open) {
          c.textContent = '?';
          c.disabled = false;
          c.setAttribute('aria-label', '뒤집힌 카드');
        }
        open = [];
      }, 700);
    });
    return card;
  });
  show();
  box.replaceChildren(info, el('div', { class: 'game-cards' }, cards));
}

// 색이 바뀌면 바로 누르기
function speedGame(box) {
  const pad = el('button', { type: 'button', class: 'game-pad' }, '눌러서 시작');
  let timer = 0;
  let from = 0;
  let waiting = false;
  pad.addEventListener('click', () => {
    if (waiting) {
      clearTimeout(timer);
      waiting = false;
      pad.textContent = '너무 빨랐어요! 다시 누르기';
      return;
    }
    if (from) {
      const ms = Math.round(performance.now() - from);
      from = 0;
      pad.classList.remove('go');
      if (!best.get('speed') || ms < best.get('speed')) best.set('speed', ms);
      pad.textContent = `${ms / 1000}초! (최고 ${best.get('speed') / 1000}초) 다시 누르기`;
      return;
    }
    waiting = true;
    pad.textContent = '초록색이 되면 누르세요';
    timer = setTimeout(() => {
      waiting = false;
      from = performance.now();
      pad.classList.add('go');
      pad.textContent = '지금!';
    }, 1500 + random(3000));
  });
  box.replaceChildren(pad);
}

const GAMES = [
  ['곱셈 달리기', mathGame],
  ['카드 짝 맞추기', cardGame],
  ['번개 손', speedGame],
];

export function render(view) {
  const box = el('section', { class: 'card game' }, message('게임을 골라 주세요.'));
  const buttons = GAMES.map(([name, play]) => {
    const button = el('button', { type: 'button', class: 'secondary' }, name);
    button.addEventListener('click', () => {
      buttons.forEach((b) => b.classList.toggle('active', b === button));
      const stage = el('div'); // 게임을 바꾸면 이전 게임 화면은 버림
      box.replaceChildren(stage);
      play(stage);
    });
    return button;
  });
  view.append(el('h1', {}, '게임'), el('div', { class: 'game-menu' }, buttons), box);
}
