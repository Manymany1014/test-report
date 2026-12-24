// 【這個檔案在做什麼】畫「進度條」。其他腳本跑的時候,用它顯示目前做到第幾步、百分之幾、花了幾秒。
// 【為什麼需要】程式執行時如果畫面沒有任何反應,你分不出它是在工作還是當掉了。
// 
// 【看懂 JavaScript 的最小知識】
//   // 開頭的是註解,電腦會忽略,是寫給人看的。
//   const x = 1;      建立一個名為 x、之後不再重新指定的變數(let 則是可以重新指定)。
//   ( a ) => a + 1    箭頭函式:收到 a,回傳 a+1。
//   { ... }           一段程式,或一個「物件」(有名字的資料集合)。
//   [ ... ]           陣列:依序排好的一串資料,第一個的編號是 0。
//   `文字 ${x}`       反引號字串,${ } 裡的內容會被換成變數的值。
// 共用進度條。用法:
//   const { Progress } = require('./progress');
//   const pb = new Progress('補值', 50); pb.tick('MICE 第 1 份'); ... pb.done();
// TTY:同一行用 \r 更新;非 TTY(如 Claude Code 的 Bash 工具):每 10% 印一行。輸出到 stderr,不干擾 stdout。
// class 是「藍圖」。下面定義進度條長什麼樣、能做哪些事;要用時再用 new Progress(...) 做出一個實體。
class Progress {
  // constructor 是「建立時自動執行」的部分。label=名稱,total=總共幾步,width=進度條畫幾格(沒指定就是 30)。
  // this.xxx 代表「這個進度條自己的資料」。
  constructor(label, total, width = 30) {
    this.label = label; this.total = total; this.width = width;
    // n=已完成步數;t0=開始時間(算耗時用);lastDecile=上次印到第幾個 10%;
    // tty=輸出的地方是不是真正的終端機視窗(!! 是把值轉成 true / false)。
    this.n = 0; this.t0 = Date.now(); this.lastDecile = -1; this.tty = !!process.stderr.isTTY;
    this.render('開始');
  }
  // tick:每做完一步呼叫一次,讓進度前進。Math.min 保證不會超過總數。
  tick(msg = '', step = 1) { this.n = Math.min(this.total, this.n + step); this.render(msg); }
  // render:實際把進度條畫出來。
  render(msg) {
    // pct 是完成比例(0~1);filled 是要塗滿幾格。「條件 ? A : B」表示條件成立取 A,否則取 B。
    const pct = this.total ? this.n / this.total : 1, filled = Math.round(pct * this.width);
    // █ 重複 filled 次,剩下用 ░ 補滿,就成了進度條的圖案。
    const bar = '█'.repeat(filled) + '░'.repeat(this.width - filled);
    const sec = ((Date.now() - this.t0) / 1000).toFixed(1);
    const line = `${this.label} [${bar}] ${String(Math.round(pct * 100)).padStart(3)}% (${this.n}/${this.total}) ${sec}s${msg ? ' · ' + msg : ''}`;
    // 在真正的終端機:用 \r 回到行首覆蓋同一行,畫面才不會洗版。
    if (this.tty) { process.stderr.write('\r' + line + '\x1b[K'); return; }
    // 不是終端機(例如輸出被其他程式接走):無法覆蓋,所以每前進 10% 才印一行,避免印出幾百行。
    // 寫到 stderr(錯誤輸出管道)是為了不和程式的「正式結果」混在一起。
    const decile = Math.floor(pct * 10);
    if (decile !== this.lastDecile || this.n === this.total) { process.stderr.write(line + '\n'); this.lastDecile = decile; }
  }
  // done:全部完成時呼叫,直接拉到 100%。
  done(msg = '完成') { this.n = this.total; this.render(msg); if (this.tty) process.stderr.write('\n'); }
}
// module.exports:把 Progress 開放給其他檔案用 require('./progress') 取得。
module.exports = { Progress };
