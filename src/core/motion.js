// 界面动效的公用入口。时长和曲线取自 base-shell.css 的 --cwn-dur / --cwn-ease，减弱动态效果时时长为 0，这里直接跳过。

/** 切换选中项用的快档；其余动画用默认的 --cwn-dur。 */
export const FAST='--cwn-dur-fast';
/** 播放一段动画；减弱动态效果时返回 null，画面停在终态。 */
export function motion(node,frames,options={},speed='--cwn-dur'){
 const css=node.ownerDocument.defaultView.getComputedStyle(node),duration=parseFloat(css.getPropertyValue(speed));
 return duration?node.animate(frames,{duration,easing:css.getPropertyValue('--cwn-ease').trim(),...options}):null;
}
/** 淡出后移除。节点立刻停止响应，调用方可以马上当它不存在。 */
export function leave(node,speed){
 const fade=motion(node,[{},{opacity:0}],{fill:'forwards'},speed);
 if(!fade){node.remove();return}
 node.inert=true;
 const drop=()=>node.remove();
 fade.finished.then(drop,drop);
}
/** 展开或收起一块内容，下方内容跟着移动。hidden 立即切换，画面随后跟上；连点时从当前高度接着走。 */
export function fold(node,open){
 const from=node.offsetHeight;
 for(const a of node.getAnimations())a.cancel();
 node.hidden=false;
 // 父级的 gap 会随节点出现和消失，用负外边距抵消，否则首尾会跳一下。
 const full=node.offsetHeight,gap=parseFloat(node.ownerDocument.defaultView.getComputedStyle(node.parentElement).rowGap)||0;
 const frame=p=>({height:`${full*p}px`,marginTop:`${gap*(p-1)}px`,opacity:p});
 node.hidden=!open;
 const play=motion(node,[frame(full?Math.min(from/full,1):0),frame(open?1:0)]);
 node.toggleAttribute('data-cwn-folding',!!play);
 play?.finished.then(()=>node.removeAttribute('data-cwn-folding'),()=>{});
}
/** 选中标记从旧项滑到新项。标记画在选中项的伪元素上，变换原点为左上角。 */
export function slideMark(from,to,pseudoElement='::before'){
 if(!from||!to||from===to)return;
 const a=from.getBoundingClientRect(),b=to.getBoundingClientRect();
 if(!a.width||!b.width)return;
 motion(to,[{transform:`translate(${a.left-b.left}px,${a.top-b.top}px) scale(${a.width/b.width},${a.height/b.height})`},{transform:'none'}],{pseudoElement},FAST);
}
