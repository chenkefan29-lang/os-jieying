// 操作系统·结婴工作台 - 5 大必考算法交互演武台引擎
// 1. 处理机调度(FCFS/SJF/SRTF/HRRN/RR) 2. 银行家算法 3. 分页十六进制换算 4. 页面置换(LRU/FIFO/OPT) 5. PV同步挖空默写

window.OS_LABS = (function () {
  'use strict';

  const round2 = v => Math.round(v * 1000) / 1000;
  const fmt = v => Number.isInteger(v) ? String(v) : String(Math.round(v * 1000) / 1000);

  // ==================== 1. 处理机调度演武 ====================
  function runScheduling(jobsInput, algo, quantum = 2) {
    const jobs = jobsInput.map((j, idx) => ({
      id: j.id || ('J' + (idx + 1)),
      arr: Number(j.arr),
      srv: Number(j.srv),
      rem: Number(j.srv),
      done: false,
      finish: 0
    }));
    const n = jobs.length;
    const gantt = [];
    const EPS = 1e-9;

    if (algo === 'FCFS' || algo === 'SJF' || algo === 'HRRN') {
      let t = Math.min(...jobs.map(j => j.arr));
      let completed = 0;
      while (completed < n) {
        const ready = jobs.filter(j => !j.done && j.arr <= t + EPS);
        if (ready.length === 0) {
          const nextArr = Math.min(...jobs.filter(j => !j.done).map(j => j.arr));
          gantt.push({ id: '空闲', start: round2(t), end: round2(nextArr), idle: true });
          t = nextArr;
          continue;
        }
        let chosen;
        if (algo === 'FCFS') {
          ready.sort((a, b) => a.arr - b.arr);
          chosen = ready[0];
        } else if (algo === 'SJF') {
          ready.sort((a, b) => (a.srv - b.srv) || (a.arr - b.arr));
          chosen = ready[0];
        } else {
          ready.sort((a, b) => {
            const ra = 1 + (t - a.arr) / a.srv;
            const rb = 1 + (t - b.arr) / b.srv;
            return (rb - ra) || (a.arr - b.arr);
          });
          chosen = ready[0];
        }
        const start = round2(t);
        const end = round2(t + chosen.srv);
        gantt.push({ id: chosen.id, start, end });
        chosen.finish = end;
        chosen.done = true;
        t = end;
        completed++;
      }
    } else if (algo === 'SRTF') {
      // 离散事件模拟，精准支持小数到达与运行时间
      let t = Math.min(...jobs.map(j => j.arr));
      let completed = 0;
      while (completed < n) {
        const ready = jobs.filter(j => !j.done && j.arr <= t + EPS);
        if (ready.length === 0) {
          const nextArr = Math.min(...jobs.filter(j => !j.done).map(j => j.arr));
          gantt.push({ id: '空闲', start: round2(t), end: round2(nextArr), idle: true });
          t = nextArr;
          continue;
        }
        ready.sort((a, b) => (a.rem - b.rem) || (a.arr - b.arr));
        const cur = ready[0];
        const futureArrs = jobs.filter(j => !j.done && j.arr > t + EPS).map(j => j.arr);
        const nextEvt = futureArrs.length ? Math.min(...futureArrs) : Infinity;
        const runFor = Math.min(cur.rem, nextEvt - t);
        const start = round2(t);
        const end = round2(t + runFor);
        const last = gantt[gantt.length - 1];
        if (last && !last.idle && last.id === cur.id && Math.abs(last.end - start) < 1e-6) {
          last.end = end;
        } else {
          gantt.push({ id: cur.id, start, end });
        }
        cur.rem = round2(cur.rem - runFor);
        t = end;
        if (cur.rem <= EPS) {
          cur.done = true;
          cur.finish = end;
          completed++;
        }
      }
    } else if (algo === 'RR') {
      const q = Math.max(0.1, Number(quantum) || 2);
      const sorted = [...jobs].sort((a, b) => a.arr - b.arr);
      let idx = 0;
      let t = sorted[0].arr;
      const queue = [];
      const enqueueArrived = (time) => {
        while (idx < n && sorted[idx].arr <= time + EPS) {
          queue.push(sorted[idx]);
          idx++;
        }
      };
      enqueueArrived(t);
      let completed = 0;
      while (completed < n) {
        if (queue.length === 0) {
          const nextT = sorted[idx].arr;
          gantt.push({ id: '空闲', start: round2(t), end: round2(nextT), idle: true });
          t = nextT;
          enqueueArrived(t);
          continue;
        }
        const cur = queue.shift();
        const runFor = Math.min(q, cur.rem);
        const start = round2(t);
        const end = round2(t + runFor);
        gantt.push({ id: cur.id, start, end });
        cur.rem = round2(cur.rem - runFor);
        t = end;
        enqueueArrived(t);
        if (cur.rem <= EPS) {
          cur.done = true;
          cur.finish = end;
          completed++;
        } else {
          queue.push(cur);
        }
      }
    }

    const rows = jobs.map(j => {
      const turn = round2(j.finish - j.arr);
      const wTurn = round2(turn / j.srv);
      return { id: j.id, arr: j.arr, srv: j.srv, finish: j.finish, turn, wTurn };
    });
    const avgTurn = round2(rows.reduce((s, r) => s + r.turn, 0) / n);
    const avgWTurn = round2(rows.reduce((s, r) => s + r.wTurn, 0) / n);
    const order = gantt.filter(g => !g.idle).map(g => g.id);
    return { gantt, rows, avgTurn, avgWTurn, order };
  }

  function randomSchedJobs() {
    const arrs = [0, 1, 2, 4];
    const jitter = Math.floor(Math.random() * 2);
    return ['J1', 'J2', 'J3', 'J4'].map((id, i) => ({
      id,
      arr: i === 0 ? 0 : arrs[i] + (Math.random() > 0.5 ? jitter : 0),
      srv: Math.floor(Math.random() * 6) + 1
    }));
  }

  // ==================== 2. 银行家算法演武 ====================
  function runBanker(total, procs, req) {
    const m = total.length;
    const n = procs.length;
    const allocSum = Array(m).fill(0);
    procs.forEach(p => p.alloc.forEach((v, j) => { allocSum[j] += v; }));
    const initAvail = total.map((v, j) => v - allocSum[j]);
    const baseProcs = procs.map(p => ({
      id: p.id,
      max: [...p.max],
      alloc: [...p.alloc],
      need: p.max.map((v, j) => v - p.alloc[j])
    }));

    let reqNote = null;
    let avail = [...initAvail];
    let testProcs = baseProcs.map(p => ({ id: p.id, max: [...p.max], alloc: [...p.alloc], need: [...p.need] }));

    if (req && req.pid) {
      const target = testProcs.find(p => p.id === req.pid);
      if (target) {
        const exceedNeed = req.vec.some((v, j) => v > target.need[j]);
        const exceedAvail = req.vec.some((v, j) => v > avail[j]);
        if (exceedNeed) {
          reqNote = { ok: false, msg: `拒绝：${req.pid} 请求 (${req.vec.join(',')}) 超过其尚需 Need (${target.need.join(',')})，非法超额！` };
          return { initAvail, baseProcs, reqNote, safe: null, trace: [], seq: [] };
        }
        if (exceedAvail) {
          reqNote = { ok: false, msg: `暂缓等待：${req.pid} 请求 (${req.vec.join(',')}) 超过系统当前可用 Available (${avail.join(',')})！` };
          return { initAvail, baseProcs, reqNote, safe: null, trace: [], seq: [] };
        }
        // 试分配
        avail = avail.map((v, j) => v - req.vec[j]);
        target.alloc = target.alloc.map((v, j) => v + req.vec[j]);
        target.need = target.need.map((v, j) => v - req.vec[j]);
      }
    }

    // 安全性检查
    const work = [...avail];
    const finish = Array(n).fill(false);
    const trace = [];
    const seq = [];
    let progress = true;
    while (progress) {
      progress = false;
      for (let i = 0; i < n; i++) {
        if (finish[i]) continue;
        const can = testProcs[i].need.every((v, j) => v <= work[j]);
        if (can) {
          const workBefore = [...work];
          for (let j = 0; j < m; j++) work[j] += testProcs[i].alloc[j];
          finish[i] = true;
          seq.push(testProcs[i].id);
          trace.push({
            id: testProcs[i].id,
            workBefore,
            need: [...testProcs[i].need],
            alloc: [...testProcs[i].alloc],
            workAfter: [...work]
          });
          progress = true;
        }
      }
    }
    const safe = finish.every(Boolean);
    if (req && req.pid) {
      reqNote = safe
        ? { ok: true, msg: `批准！试分配后 Available=(${avail.join(',')})，存在安全序列：${seq.join(' → ')}。` }
        : { ok: false, msg: `拒绝并撤回试分配！试分后 Available=(${avail.join(',')})，系统进入不安全状态（无法找到完整安全序列）。` };
    }
    return { initAvail, availAfterReq: avail, baseProcs, testProcs, reqNote, safe, trace, seq };
  }

  function randomBankerCase() {
    // 构造一个合理三资源四进程场景（大概率安全，偶尔临界）
    const allocs = [
      [1, 0, 1],
      [2, 1, 0],
      [1, 1, 2],
      [0, 1, 1]
    ].map(r => r.map(v => v + Math.floor(Math.random() * 2)));
    const needs = [
      [2, 1, 1],
      [1, 2, 1],
      [3, 1, 2],
      [1, 1, 2]
    ].map(r => r.map(v => Math.max(0, v + Math.floor(Math.random() * 2) - (Math.random() > 0.7 ? 1 : 0))));
    const procs = allocs.map((a, i) => ({
      id: 'P' + i,
      alloc: a,
      max: a.map((v, j) => v + needs[i][j])
    }));
    const sumA = [0, 1, 2].map(j => allocs.reduce((s, r) => s + r[j], 0));
    const avail = [1 + Math.floor(Math.random() * 3), 1 + Math.floor(Math.random() * 2), 1 + Math.floor(Math.random() * 3)];
    const total = sumA.map((v, j) => v + avail[j]);
    return { total, procs };
  }

  // ==================== 3. 分页地址变换演武 ====================
  function runPaging(pageKB, pageTable, rawAddr) {
    const L = pageKB * 1024;
    const offsetBits = Math.round(Math.log2(L));
    const s = String(rawAddr || '').trim();
    const isHex = /^0x/i.test(s) || /[a-f]/i.test(s);
    const addr = isHex ? parseInt(s.replace(/^0x/i, ''), 16) : parseInt(s, 10);
    if (Number.isNaN(addr) || addr < 0) {
      return { valid: false, error: '请输入合法的非负十进制或十六进制地址（如 0x05B7 或 2170）' };
    }
    const p = Math.floor(addr / L);
    const d = addr % L;
    const hexAddr = '0x' + addr.toString(16).toUpperCase().padStart(4, '0');
    const hexL = '0x' + L.toString(16).toUpperCase();
    const hexD = '0x' + d.toString(16).toUpperCase().padStart(Math.ceil(offsetBits / 4), '0');

    if (p >= pageTable.length) {
      return {
        valid: true, status: 'oob',
        addr, hexAddr, L, hexL, offsetBits, p, d, hexD,
        summary: `地址越界中断！计算得页号 p = ${p}，超出该进程合法页号范围 0～${pageTable.length - 1}。`
      };
    }
    const entry = pageTable[p];
    if (!entry.present) {
      return {
        valid: true, status: 'fault',
        addr, hexAddr, L, hexL, offsetBits, p, d, hexD, entry,
        summary: `缺页中断！页号 p = ${p} 合法，但页表存在位 P = 0（该页尚未调入内存）。`
      };
    }
    const phys = entry.frame * L + d;
    const hexPhys = '0x' + phys.toString(16).toUpperCase().padStart(4, '0');
    return {
      valid: true, status: 'hit',
      addr, hexAddr, L, hexL, offsetBits, p, d, hexD, entry, phys, hexPhys,
      summary: `命中转换成功！物理地址 = ${entry.frame} × ${hexL} + ${hexD} = ${hexPhys}（十进制 ${phys}）。`
    };
  }

  function randomPagingCase() {
    const sizes = [1, 2, 4];
    const pageKB = sizes[Math.floor(Math.random() * sizes.length)];
    const L = pageKB * 1024;
    const frames = [3, 5, 7, 9, 11, 13].sort(() => Math.random() - 0.5);
    const pt = [0, 1, 2, 3, 4].map(i => ({
      page: i,
      frame: frames[i],
      present: i === 2 ? 0 : 1
    }));
    const roll = Math.random();
    let addr;
    if (roll < 0.65) {
      const p = [0, 1, 3, 4][Math.floor(Math.random() * 4)];
      addr = p * L + Math.floor(Math.random() * L);
    } else if (roll < 0.85) {
      addr = 2 * L + Math.floor(Math.random() * L); // 缺页
    } else {
      addr = (5 + Math.floor(Math.random() * 3)) * L + Math.floor(Math.random() * L); // 越界
    }
    return { pageKB, pageTable: pt, addrHex: '0x' + addr.toString(16).toUpperCase().padStart(4, '0') };
  }

  // ==================== 4. 页面置换演武（LRU / FIFO / OPT） ====================
  function runPageReplace(seqArr, frameCount, algo) {
    const frames = Array(frameCount).fill(null);
    const meta = Array(frameCount).fill(0); // FIFO: 加载时刻; LRU: 最近使用时刻
    const steps = [];
    let faults = 0;
    let replacements = 0;

    seqArr.forEach((page, stepIdx) => {
      const hitIdx = frames.indexOf(page);
      if (hitIdx !== -1) {
        if (algo === 'LRU') meta[hitIdx] = stepIdx;
        steps.push({ page, frames: [...frames], fault: false, evicted: null });
        return;
      }
      faults++;
      const emptyIdx = frames.indexOf(null);
      if (emptyIdx !== -1) {
        frames[emptyIdx] = page;
        meta[emptyIdx] = stepIdx;
        steps.push({ page, frames: [...frames], fault: true, evicted: null });
        return;
      }
      // 满块需置换
      replacements++;
      let victim = 0;
      if (algo === 'FIFO' || algo === 'LRU') {
        for (let i = 1; i < frameCount; i++) {
          if (meta[i] < meta[victim]) victim = i;
        }
      } else if (algo === 'OPT') {
        let farthest = -1;
        for (let i = 0; i < frameCount; i++) {
          let nextUse = seqArr.indexOf(frames[i], stepIdx + 1);
          if (nextUse === -1) nextUse = Infinity;
          if (nextUse > farthest) {
            farthest = nextUse;
            victim = i;
          }
        }
      }
      const evicted = frames[victim];
      frames[victim] = page;
      meta[victim] = stepIdx;
      steps.push({ page, frames: [...frames], fault: true, evicted });
    });

    const faultRate = seqArr.length ? ((faults / seqArr.length) * 100).toFixed(2) + '%' : '0%';
    return { steps, faults, replacements, total: seqArr.length, faultRate };
  }

  function randomReplaceSeq() {
    const len = 12;
    const arr = [];
    for (let i = 0; i < len; i++) arr.push(Math.floor(Math.random() * 7) + 1);
    return arr.join(', ');
  }

  // ==================== 5. PV 信号量同步挖空演武模板 ====================
  const PV_MODELS = [
    {
      id: 'pv_bank',
      name: '银行取号机（1 窗口 10 座）',
      desc: '经典 10 分真题模型！顾客有空座时互斥使用取号机取号并等待叫号；营业员空闲时叫号服务。',
      code:
`semaphore empty = {{10}};   // 空闲等候座位数
semaphore mutex = {{1}};    // 互斥使用取号机
semaphore full = {{0}};     // 已取号等待服务的顾客数
semaphore service = {{0}};  // 营业员叫号同步

process 顾客() {
  {{P(empty)}};       // 申请空座位
  {{P(mutex)}};       // 互斥占取号机
  从取号机获得一个号码;
  {{V(mutex)}};       // 释放取号机
  {{V(full)}};        // 通知营业员有顾客排队
  {{P(service)}};     // 等待叫号
  {{V(empty)}};       // 离开座位释放空座
  获得服务;
}

process 营业员() {
  while (TRUE) {
    {{P(full)}};      // 等待有顾客取号
    叫号;
    {{V(service)}};   // 通知顾客前往窗口
    为顾客服务;
  }
}`
    },
    {
      id: 'pv_pc',
      name: '生产者 - 消费者（容量 N）',
      desc: '一切同步题母版！核心死律：先同步 P(empty/full)，后互斥 P(mutex)，顺序颠倒即死锁！',
      code:
`semaphore empty = {{N}};   // 缓冲区空槽位数
semaphore full = {{0}};    // 缓冲区已有产品数
semaphore mutex = {{1}};   // 互斥访问缓冲区

producer() {
  while (TRUE) {
    x = produce();
    {{P(empty)}};     // 先申请空位
    {{P(mutex)}};     // 再加互斥锁
    put(x);
    {{V(mutex)}};
    {{V(full)}};      // 产品数 +1
  }
}

consumer() {
  while (TRUE) {
    {{P(full)}};      // 先等产品
    {{P(mutex)}};     // 再加互斥锁
    y = take();
    {{V(mutex)}};
    {{V(empty)}};     // 空位数 +1
    consume(y);
  }
}`
    },
    {
      id: 'pv_oddeven',
      name: '奇偶数分类消费（408 变形）',
      desc: 'P1 放正整数，P2 只取奇数，P3 只取偶数——必须把 full 拆成 odd 与 even 两个同步信号量！',
      code:
`semaphore empty = {{N}};
semaphore mutex = {{1}};
semaphore odd = {{0}};     // 奇数个数
semaphore even = {{0}};    // 偶数个数

P1() { while(1) { x = produce(); {{P(empty)}}; {{P(mutex)}}; put(x); {{V(mutex)}}; if (x%2==1) {{V(odd)}}; else {{V(even)}}; } }
P2() { while(1) { {{P(odd)}}; {{P(mutex)}}; getodd(); {{V(mutex)}}; {{V(empty)}}; countodd(); } }
P3() { while(1) { {{P(even)}}; {{P(mutex)}}; geteven(); {{V(mutex)}}; {{V(empty)}}; counteven(); } }`
    },
    {
      id: 'pv_rw',
      name: '读者 - 写者（读写公平版）',
      desc: '第一名读者锁文件，最后一名读者解锁；额外加排队锁 w 防止源源不断的读者饿死写者！',
      code:
`int count = {{0}};        // 当前读者数
semaphore rw = {{1}};     // 文件读写/写写互斥
semaphore mutex = {{1}};  // 保护 count 更新
semaphore w = {{1}};      // 排队锁（防写者饥饿）

writer() {
  while (TRUE) {
    {{P(w)}};
    {{P(rw)}};
    write_file();
    {{V(rw)}};
    {{V(w)}};
  }
}

reader() {
  while (TRUE) {
    {{P(w)}};
    {{P(mutex)}};
    if (count == 0) {{P(rw)}};  // 首位读者锁文件
    count++;
    {{V(mutex)}};
    {{V(w)}};
    read_file();
    {{P(mutex)}};
    count--;
    if (count == 0) {{V(rw)}};  // 末位读者放锁
    {{V(mutex)}};
  }
}`
    },
    {
      id: 'pv_phil',
      name: '哲学家进餐（防死锁）',
      desc: '5 根筷子 + room=4（最多允许 4 人同时尝试拿筷子），彻底打破 5 人各持左筷的循环等待！',
      code:
`semaphore chop[5] = {1, 1, 1, 1, 1};
semaphore room = {{4}};    // 若改为 m 个碗则初值 min(m, n-1)

philosopher(int i) {
  while (TRUE) {
    think();
    {{P(room)}};                // 限流防循环等待
    {{P(chop[i])}};             // 拿左筷
    {{P(chop[(i+1)%5])}};       // 拿右筷（别忘取余 %5）
    eat();
    {{V(chop[(i+1)%5])}};
    {{V(chop[i])}};
    {{V(room)}};
  }
}`
    }
  ];

  return {
    fmt,
    runScheduling,
    randomSchedJobs,
    runBanker,
    randomBankerCase,
    runPaging,
    randomPagingCase,
    runPageReplace,
    randomReplaceSeq,
    PV_MODELS
  };
})();
