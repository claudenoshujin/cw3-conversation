// 界面动效的公用入口。时长和曲线取自 base-shell.css 的 --cwn-dur / --cwn-ease，减弱动态效果时时长为 0，这里直接跳过。

/** 播放一段动画；不该播时返回 null，画面停在终态。 */
export function motion(node,frames,options={}){
 const css=node.animate&&node.ownerDocument?.defaultView?.getComputedStyle(node);
 const duration=css?parseFloat(css.getPropertyValue('--cwn-dur'))||0:0;
 return duration?node.animate(frames,{duration,easing:css.getPropertyValue('--cwn-ease').trim(),...options}):null;
}
/** 淡出后移除。节点立刻停止响应，调用方可以马上当它不存在。 */
export function leave(node){
 const fade=motion(node,[{},{opacity:0}],{fill:'forwards'});
 if(!fade){node.remove();return}
 node.inert=true;
 const drop=()=>node.remove();
 fade.finished.then(drop,drop);
}
/** 选中标记从旧项滑到新项。标记画在选中项的 ::before 上，变换原点为左上角。 */
export function slideMark(from,to){
 if(!from||!to||from===to||!to.animate)return;
 const a=from.getBoundingClientRect(),b=to.getBoundingClientRect();
 if(!a.width||!b.width)return;
 motion(to,[{transform:`translate(${a.left-b.left}px,${a.top-b.top}px) scale(${a.width/b.width},${a.height/b.height})`},{transform:'none'}],{pseudoElement:'::before'});
}
