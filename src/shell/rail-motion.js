import { motion } from '../core/motion.js';

// 侧栏开合的画面：侧栏滑入滑出，对话区跟着平移。开关状态由 rail.js 立即切换，这里不参与。
export function createRailMotion({ root, rail, header, chatShell }) {
  let playing = [], open = null;

  /** 当前开到几成（0 关，1 开）；动画被打断时从这里接着走。 */
  function position() {
    const progress = playing[0]?.effect?.getComputedTiming().progress;
    if (progress == null) return open ? 1 : 0;
    return open ? progress : 1 - progress;
  }

  /** apply 负责切换状态；animate 为假时（首次显示、横竖屏切换）只切状态。 */
  return function play(next, apply, animate) {
    const from = position();
    const wasWide = rail.offsetWidth;
    for (const a of playing) a.cancel();
    playing = [];
    apply();
    open = next;
    rail.toggleAttribute('data-cwn-leaving', !next && animate);
    if (!animate) return;

    const width = wasWide || rail.offsetWidth, to = next ? 1 : 0;
    const mobile = root.dataset.cwnMode === 'mobile';
    const run = (node, frame) => { const a = node && motion(node, [frame(from), frame(to)]); if (a) playing.push(a); };
    run(rail, p => ({ transform: `translateX(${(p - 1) * 100}%)` }));
    if (mobile) {
      const push = p => ({ transform: `translateX(${p * width}px)`, clipPath: `inset(0 ${p * width}px 0 0)` });
      run(header, push);
      run(chatShell, push);
    } else {
      // 正文居中，宽度变化时中线只移动半个侧栏；顶栏的位移走 CSS 的 left 过渡。
      run(chatShell, p => ({ transform: `translateX(${(p - to) * width / 2}px)` }));
    }
    const done = () => { if (!playing.length || playing[0] === slide) { rail.removeAttribute('data-cwn-leaving'); playing = []; } };
    const slide = playing[0];
    if (slide) slide.finished.then(done, () => {}); else done();
  };
}
