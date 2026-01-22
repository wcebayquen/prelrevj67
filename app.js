(function () {
  'use strict';

  const screen = document.getElementById('screen');
  const homeBtn = document.getElementById('homeBtn');
  const flashBtn = document.getElementById('flashBtn');

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }

  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function normaliseTyped(s) {
    return String(s)
      .replace(/\r\n/g, '\n')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/\s*;\s*$/, ';'); // ensure trailing semicolon if user typed it
  }

  function showHome(errMsg) {
    homeBtn.classList.add('primary');
    flashBtn.classList.remove('primary');

    const total = Array.isArray(window.QUESTION_BANK) ? window.QUESTION_BANK.length : 0;

    screen.innerHTML = `
      <div class="card">
        <div class="qmeta">
          <div class="pill"><strong>Ready</strong> <span class="small">Question bank: ${total}</span></div>
          ${errMsg ? `<div class="pill" style="border-color:rgba(251,113,133,.45);background:rgba(251,113,133,.12)">Quiz failed to load</div>` : ``}
        </div>

        ${errMsg ? `<div class="explain"><strong>Quiz failed to load.</strong><br>${escapeHtml(errMsg)}</div><div class="divider"></div>` : ``}

        <div class="grid">
          <div class="card">
            <label>Mode</label>
            <select id="modeSel">
              <option value="MCQ">Multiple choice only</option>
              <option value="TYPE">Typing only (fill the missing line)</option>
              <option value="BOTH" selected>Everything (mixed)</option>
            </select>

            <div style="height:12px"></div>

            <label>Which items?</label>
            <select id="catSel">
              <option value="ALL" selected>All topics</option>
              <option value="W4">Control Structures / Week 4 focus</option>
              <option value="STR">compareTo / Strings</option>
              <option value="SW">switch/case</option>
              <option value="LOOP">loops</option>
              <option value="IO">printf / precedence</option>
              <option value="EX">JOptionPane & Exceptions</option>
              <option value="MAIN">main/args & syntax</option>
            </select>

            <div style="height:12px"></div>

            <label>How many questions?</label>
            <input id="countInp" type="number" min="5" max="300" value="30"/>

            <div style="height:14px"></div>

            <button id="startBtn" class="primary" type="button">Start</button>
            <div class="small" style="margin-top:10px">You can go Back/Next. Questions and option order shuffle every run.</div>
          </div>

          <div class="card">
            <div class="small">What you’ll practise:</div>
            <div style="height:10px"></div>
            <div class="pill">if / else</div>
            <div class="pill">switch fall-through</div>
            <div class="pill">loops</div>
            <div class="pill">compareTo / ASCII order</div>
            <div class="pill">printf formatting</div>
            <div class="pill">main(String[] args)</div>
            <div class="pill">JOptionPane</div>
            <div class="pill">exceptions</div>
            <div class="divider"></div>
            <div class="small">Flashcards mode shows “front” then reveal the explanation as the “back”.</div>
          </div>
        </div>
      </div>
    `;

    const startBtn = document.getElementById('startBtn');
    startBtn.addEventListener('click', () => {
      if (!Array.isArray(window.QUESTION_BANK) || window.QUESTION_BANK.length === 0) {
        showHome('questions.js did not load. Make sure you extracted the whole zip, then open index.html.');
        return;
      }
      const mode = document.getElementById('modeSel').value;
      const cat = document.getElementById('catSel').value;
      let count = parseInt(document.getElementById('countInp').value, 10);
      if (!Number.isFinite(count)) count = 30;
      count = Math.max(5, Math.min(300, count));
      startQuiz({ mode, cat, count });
    });
  }

  let state = null;

  function filterCat(item, cat) {
    if (cat === 'ALL') return true;
    if (cat === 'W4') return true; // bank is already W4 heavy
    const c = (item.cat || '').toLowerCase();
    if (cat === 'STR') return c.includes('string');
    if (cat === 'SW') return c.includes('switch');
    if (cat === 'LOOP') return c.includes('loop');
    if (cat === 'IO') return c.includes('printf') || c.includes('precedence');
    if (cat === 'EX') return c.includes('exception') || c.includes('i/o & exceptions');
    if (cat === 'MAIN') return c.includes('main') || c.includes('fill-in') || c.includes('syntax');
    return true;
  }

  function startQuiz({ mode, cat, count }) {
    homeBtn.classList.remove('primary');
    flashBtn.classList.remove('primary');

    // build working set
    let items = window.QUESTION_BANK.filter(it => filterCat(it, cat));
    if (mode !== 'BOTH') items = items.filter(it => it.type === mode);

    // shuffle questions
    items = shuffle(items.slice());

    // clamp count
    const picked = items.slice(0, Math.min(count, items.length));

    // randomise options per question (MCQ)
    const quiz = picked.map((it, idx) => {
      const q = JSON.parse(JSON.stringify(it)); // deep-ish copy
      q._idx = idx;
      if (q.type === 'MCQ') {
        const correctText = q.options[q.answer];
        const newOpts = shuffle(q.options.slice());
        q.options = newOpts;
        q.answer = newOpts.indexOf(correctText);
      }
      return q;
    });

    state = {
      quiz,
      mode,
      cat,
      count: quiz.length,
      at: 0,
      answers: Array(quiz.length).fill(null), // {choiceIndex, typed, correct, revealed}
      score: 0
    };

    renderQuestion();
  }

  function renderQuestion() {
    const q = state.quiz[state.at];
    const saved = state.answers[state.at];

    const progress = `${state.at + 1} / ${state.quiz.length}`;
    const cat = q.cat ? escapeHtml(q.cat) : '—';

    let body = '';
    if (q.type === 'MCQ') {
      const optsHtml = q.options.map((opt, i) => {
        const chosen = saved && saved.choiceIndex === i;
        const locked = saved && saved.revealed;
        let cls = 'opt';
        if (locked) {
          if (i === q.answer) cls += ' correct';
          else if (chosen && i !== q.answer) cls += ' wrong';
        }
        return `
          <label class="${cls}">
            <input type="radio" name="opt" value="${i}" ${chosen ? 'checked' : ''} ${locked ? 'disabled' : ''}/>
            <div>${escapeHtml(opt)}</div>
          </label>
        `;
      }).join('');
      body = `
        <pre>${escapeHtml(q.q)}</pre>
        <div class="options">${optsHtml}</div>
      `;
    } else {
      const typed = saved && typeof saved.typed === 'string' ? saved.typed : '';
      const locked = saved && saved.revealed;
      body = `
        <pre>${escapeHtml(q.q)}</pre>
        <div class="inputline">
          <input id="typedInp" type="text" placeholder="Type the missing line exactly…" value="${escapeHtml(typed)}" ${locked ? 'disabled' : ''}/>
          <button id="checkBtn" class="primary" type="button" ${locked ? 'disabled' : ''}>Check</button>
        </div>
        <div class="small">Expected: a single Java line (including semicolon if needed).</div>
      `;
    }

    const showExplain = saved && saved.revealed;
    const correct = saved && saved.correct === true;
    const wrong = saved && saved.revealed && saved.correct === false;

    const statusHtml = showExplain
      ? `<div class="status ${correct ? 'good' : 'bad'}">${correct ? 'Correct.' : 'Incorrect.'}</div>
         <div class="explain"><strong>Explanation:</strong> ${escapeHtml(q.explain)}${q.type === 'TYPE' ? `<div class="divider"></div><div class="small"><strong>One correct answer:</strong> <code>${escapeHtml(q.answerText)}</code></div>` : ''}</div>`
      : '';

    screen.innerHTML = `
      <div class="card">
        <div class="qmeta">
          <div class="pill"><strong>${progress}</strong> <span class="small">${cat}</span></div>
          <div class="pill"><span class="small">Score so far:</span> <strong>${calcScore()}</strong></div>
        </div>

        ${body}

        ${statusHtml}

        <div class="footerbar">
          <div class="btnrow">
            <button id="backBtn" type="button" ${state.at === 0 ? 'disabled' : ''}>Back</button>
            <button id="nextBtn" type="button" ${state.at === state.quiz.length - 1 ? 'disabled' : ''}>Next</button>
          </div>

          <div class="btnrow">
            <button id="revealBtn" type="button" ${showExplain ? 'disabled' : ''}>Submit / Reveal</button>
            <button id="finishBtn" class="primary" type="button">Finish</button>
          </div>
        </div>
      </div>
    `;

    document.getElementById('backBtn').onclick = () => { state.at--; renderQuestion(); };
    document.getElementById('nextBtn').onclick = () => { state.at++; renderQuestion(); };
    document.getElementById('finishBtn').onclick = () => showResults();

    const revealBtn = document.getElementById('revealBtn');
    revealBtn.onclick = () => {
      if (q.type === 'MCQ') {
        const checked = screen.querySelector('input[name="opt"]:checked');
        if (!checked) return;
        const choiceIndex = parseInt(checked.value, 10);
        const isCorrect = choiceIndex === q.answer;
        state.answers[state.at] = { choiceIndex, correct: isCorrect, revealed: true };
        renderQuestion();
      } else {
        const inp = document.getElementById('typedInp');
        const typed = inp ? inp.value : '';
        const isCorrect = normaliseTyped(typed) === normaliseTyped(q.answerText);
        state.answers[state.at] = { typed, correct: isCorrect, revealed: true };
        renderQuestion();
      }
    };

    if (q.type === 'TYPE') {
      const checkBtn = document.getElementById('checkBtn');
      if (checkBtn) {
        checkBtn.onclick = () => revealBtn.click();
      }
    }

    // Persist selection live (before reveal)
    if (q.type === 'MCQ') {
      screen.querySelectorAll('input[name="opt"]').forEach(r => {
        r.addEventListener('change', () => {
          const choiceIndex = parseInt(r.value, 10);
          if (!state.answers[state.at] || !state.answers[state.at].revealed) {
            state.answers[state.at] = { choiceIndex, revealed: false, correct: null };
          }
        });
      });
    } else {
      const inp = document.getElementById('typedInp');
      if (inp) {
        inp.addEventListener('input', () => {
          if (!state.answers[state.at] || !state.answers[state.at].revealed) {
            state.answers[state.at] = { typed: inp.value, revealed: false, correct: null };
          }
        });
      }
    }
  }

  function calcScore() {
    let s = 0;
    for (let i = 0; i < state.quiz.length; i++) {
      if (state.answers[i] && state.answers[i].revealed && state.answers[i].correct) s++;
    }
    return s;
  }

  function showResults() {
    const correct = calcScore();
    const total = state.quiz.length;
    const pct = total ? Math.round((correct / total) * 100) : 0;

    screen.innerHTML = `
      <div class="card">
        <div class="pill"><strong>Finished</strong> <span class="small">Results</span></div>
        <div style="height:12px"></div>
        <div class="card">
          <div style="font-size:18px;font-weight:800">${correct} / ${total}</div>
          <div class="small">Score: ${pct}%</div>
        </div>

        <div class="divider"></div>

        <div class="btnrow">
          <button id="reviewBtn" type="button">Review answers</button>
          <button id="restartBtn" class="primary" type="button">New run</button>
        </div>

        <div class="small" style="margin-top:10px">New run reshuffles questions and re-randomises choices.</div>
      </div>
    `;
    document.getElementById('reviewBtn').onclick = () => { state.at = 0; renderQuestion(); };
    document.getElementById('restartBtn').onclick = () => showHome();
  }

  function showFlashcards() {
    homeBtn.classList.remove('primary');
    flashBtn.classList.add('primary');

    if (!Array.isArray(window.QUESTION_BANK) || window.QUESTION_BANK.length === 0) {
      showHome('questions.js did not load.');
      return;
    }

    let cards = shuffle(window.QUESTION_BANK.slice());
    let at = 0;
    let revealed = false;

    function render() {
      const it = cards[at];
      const front = it.q;
      const back = it.explain + (it.type === 'TYPE' ? `\n\nOne correct answer: ${it.answerText}` : '');
      screen.innerHTML = `
        <div class="card">
          <div class="qmeta">
            <div class="pill"><strong>Flashcards</strong> <span class="small">${at + 1} / ${cards.length}</span></div>
            <div class="pill"><span class="small">${escapeHtml(it.cat || '')}</span></div>
          </div>

          <pre>${escapeHtml(revealed ? back : front)}</pre>

          <div class="footerbar">
            <div class="btnrow">
              <button id="prev" type="button" ${at===0?'disabled':''}>Prev</button>
              <button id="next" type="button" ${at===cards.length-1?'disabled':''}>Next</button>
            </div>
            <div class="btnrow">
              <button id="flip" class="primary" type="button">${revealed ? 'Show front' : 'Reveal answer'}</button>
            </div>
          </div>
        </div>
      `;
      document.getElementById('prev').onclick = () => { at--; revealed=false; render(); };
      document.getElementById('next').onclick = () => { at++; revealed=false; render(); };
      document.getElementById('flip').onclick = () => { revealed=!revealed; render(); };
    }

    render();
  }

  homeBtn.addEventListener('click', () => showHome());
  flashBtn.addEventListener('click', () => showFlashcards());

  // Boot
  try {
    if (!Array.isArray(window.QUESTION_BANK)) throw new Error('QUESTION_BANK not found. questions.js did not load.');
    if (window.QUESTION_BANK.length < 1) throw new Error('QUESTION_BANK is empty.');
    showHome();
  } catch (e) {
    showHome(e && e.message ? e.message : 'Unknown error');
  }
})();