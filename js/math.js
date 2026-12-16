/* Work a math problem out of text read from a picture.

   The result is the answer and the steps. A picture that is not a problem
   returns null, so the page does not invent a number. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LumenMath = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function gcd(a, b) {
    a = Math.abs(a);
    b = Math.abs(b);
    while (b) {
      const t = a % b;
      a = b;
      b = t;
    }
    return a || 1;
  }

  function rat(n, d) {
    if (d == null) d = 1;
    if (!Number.isFinite(n) || !Number.isFinite(d) || d === 0) throw new Error('bad');
    n = Math.trunc(n);
    d = Math.trunc(d);
    if (d < 0) {
      n = -n;
      d = -d;
    }
    const g = gcd(n, d);
    return [n / g, d / g];
  }

  function radd(a, b) { return rat(a[0] * b[1] + b[0] * a[1], a[1] * b[1]); }
  function rsub(a, b) { return rat(a[0] * b[1] - b[0] * a[1], a[1] * b[1]); }
  function rmul(a, b) { return rat(a[0] * b[0], a[1] * b[1]); }
  function rdiv(a, b) {
    if (b[0] === 0) throw new Error('div0');
    return rat(a[0] * b[1], a[1] * b[0]);
  }
  function rneg(a) { return rat(-a[0], a[1]); }
  function rzero(a) { return !a || a[0] === 0; }
  function rone(a) { return a[0] === a[1]; }
  function rnum(a) { return a[0] / a[1]; }
  function rstr(a) {
    if (a[1] === 1) return String(a[0]);
    return a[0] + '/' + a[1];
  }

  function key(x, y) { return x + ',' + y; }

  function pget(p, x, y) { return p[key(x, y)] || [0, 1]; }

  function pset(p, x, y, v) {
    if (x < 0 || y < 0 || x > 2 || y > 2 || x + y > 2) throw new Error('degree');
    if (rzero(v)) delete p[key(x, y)];
    else p[key(x, y)] = v;
  }

  function padd(a, b) {
    const o = Object.assign({}, a);
    Object.keys(b).forEach((k) => {
      const parts = k.split(',').map(Number);
      pset(o, parts[0], parts[1], radd(pget(o, parts[0], parts[1]), b[k]));
    });
    return o;
  }

  function pscale(p, s) {
    const o = {};
    Object.keys(p).forEach((k) => {
      const parts = k.split(',').map(Number);
      pset(o, parts[0], parts[1], rmul(p[k], s));
    });
    return o;
  }

  function pneg(p) { return pscale(p, [-1, 1]); }
  function psub(a, b) { return padd(a, pneg(b)); }

  function pmul(a, b) {
    const o = {};
    Object.keys(a).forEach((ka) => {
      Object.keys(b).forEach((kb) => {
        const pa = ka.split(',').map(Number);
        const pb = kb.split(',').map(Number);
        const x = pa[0] + pb[0];
        const y = pa[1] + pb[1];
        pset(o, x, y, radd(pget(o, x, y), rmul(a[ka], b[kb])));
      });
    });
    return o;
  }

  function pconst(n) {
    const p = {};
    pset(p, 0, 0, n);
    return p;
  }

  function pvar(name) {
    const p = {};
    pset(p, name === 'x' ? 1 : 0, name === 'y' ? 1 : 0, [1, 1]);
    return p;
  }

  function intSqrt(n) {
    if (n < 0) return null;
    const s = Math.round(Math.sqrt(n));
    if (s * s === n) return s;
    return null;
  }

  function rsqrt(a) {
    if (a[0] < 0) return null;
    const ns = intSqrt(a[0]);
    const ds = intSqrt(a[1]);
    if (ns == null || ds == null) return null;
    return rat(ns, ds);
  }

  function normalize(raw) {
    let s = String(raw || '').replace(/\r/g, '\n').replace(/[|]/g, '\n');
    s = s.replace(/[−–—]/g, '-');
    s = s.replace(/[×·∙]/g, 'x');
    s = s.replace(/÷/g, '/');
    s = s.replace(/²/g, '^2').replace(/³/g, '^3');
    s = s.replace(/(\d)\s*[Il]\s*(?=[xX])/g, '$1');
    s = s.replace(/\bXx(?=\s*[+\-=])/g, 'x');
    s = s.replace(/([xXyY])\^?2(?!\d)/g, (m, v) => v.toLowerCase() + '^2');
    s = s.replace(/(\d)\s*[xX]\s*(?=\d)/g, '$1*');
    if ((s.match(/=/g) || []).length >= 2) s = s.replace(/=(?=\s*-)/, '');
    return s;
  }

  function pretty(s) {
    return String(s || '')
      .replace(/\s+/g, '')
      .replace(/\^2/g, '²')
      .replace(/-/g, ' − ')
      .replace(/\+/g, ' + ')
      .replace(/=/g, ' = ')
      .replace(/\*/g, ' × ')
      .replace(/\s+/g, ' ')
      .replace(/\( /g, '(')
      .replace(/ \)/g, ')')
      .trim();
  }

  function coeffVar(coeff, name) {
    if (coeff[0] === coeff[1]) return name;
    if (coeff[0] === -coeff[1]) return '−' + name;
    return rstr(coeff) + name;
  }

  function numbersIn(text) {
    const found = [];
    const re = /\d+(?:\.\d+)?/g;
    let m;
    while ((m = re.exec(text))) found.push(m[0]);
    return found;
  }

  function solveWord(norm) {
    const lower = norm.toLowerCase();
    const nums = numbersIn(norm);
    if (/hypotenus|pythag/.test(lower)) {
      if (nums.length !== 2) return null;
      const a = Number(nums[0]);
      const b = Number(nums[1]);
      if (!(a > 0) || !(b > 0)) return null;
      const sum = a * a + b * b;
      const root = Math.sqrt(sum);
      const shown = Number.isInteger(root) ? String(root) : String(Math.round(root * 1000) / 1000);
      return {
        answer: shown,
        steps: [
          nums[0] + '² + ' + nums[1] + '² = ' + (a * a) + ' + ' + (b * b) + ' = ' + sum,
          '√' + sum + ' = ' + shown
        ],
        read: 'hypotenuse, legs ' + nums[0] + ' and ' + nums[1]
      };
    }
    if (/area/.test(lower) && /rectangle|long|wide/.test(lower)) {
      if (nums.length !== 2) return null;
      const a = Number(nums[0]);
      const b = Number(nums[1]);
      if (!(a > 0) || !(b > 0)) return null;
      const prod = a * b;
      const shown = Number.isInteger(prod) ? String(prod) : String(Math.round(prod * 1000) / 1000);
      return {
        answer: shown,
        steps: [nums[0] + ' × ' + nums[1] + ' = ' + shown],
        read: 'area of a ' + nums[0] + ' by ' + nums[1] + ' rectangle'
      };
    }
    return null;
  }

  function prepare(s) {
    let t = s.replace(/\s+/g, ' ').trim();
    t = t.replace(/^(what is|what's|whats|calculate|compute|find|simplify)\s+/i, '');
    t = t.replace(/^solve\s+for\s+[a-z]\s*:?\s*/i, '');
    t = t.replace(/^solve\s+the\s+system\s*:?\s*/i, '');
    t = t.replace(/^solve\s*:?\s*/i, '');
    t = t.replace(/\?+\s*$/g, '').trim();
    return t;
  }

  function splitEquations(s) {
    const count = (s.match(/=/g) || []).length;
    if (count <= 1) return [s];
    const parts = [];
    const finder = /=\s*-?\d+(?:\.\d+)?(?:\/\d+)?(?=\s+[xy0-9(])/gi;
    let last = 0;
    let m;
    while ((m = finder.exec(s))) {
      const end = m.index + m[0].length;
      parts.push(s.slice(last, end).trim());
      last = end;
    }
    const tail = s.slice(last).trim();
    if (tail) parts.push(tail);
    if (parts.length < 2) return null;
    return parts;
  }

  function tokenize(s) {
    const tokens = [];
    let i = 0;
    while (i < s.length) {
      const c = s[i];
      if (/\s/.test(c)) { i += 1; continue; }
      if (/[0-9.]/.test(c)) {
        let j = i + 1;
        while (j < s.length && /[0-9.]/.test(s[j])) j += 1;
        tokens.push({ t: 'num', v: s.slice(i, j) });
        i = j;
        continue;
      }
      if (/[a-z]/i.test(c)) {
        const name = c.toLowerCase();
        if (name !== 'x' && name !== 'y') throw new Error('var');
        tokens.push({ t: 'var', v: name });
        i += 1;
        continue;
      }
      if ('+-*/^()='.includes(c)) {
        tokens.push({ t: c });
        i += 1;
        continue;
      }
      throw new Error('char');
    }
    return tokens;
  }

  function parseTokens(tokens) {
    let i = 0;
    function peek() { return tokens[i]; }
    function eat(kind) {
      const t = tokens[i];
      if (!t || (kind && t.t !== kind)) throw new Error('parse');
      i += 1;
      return t;
    }
    function parseExpr() {
      let left = parseTerm();
      while (peek() && (peek().t === '+' || peek().t === '-')) {
        const op = eat().t;
        const right = parseTerm();
        left = op === '+' ? padd(left, right) : psub(left, right);
      }
      return left;
    }
    function parseTerm() {
      let left = parseFactor();
      while (true) {
        const next = peek();
        if (!next) break;
        if (next.t === '*' || next.t === '/') {
          const op = eat().t;
          const right = parseFactor();
          if (op === '/') {
            const c = right['0,0'];
            if (!c || Object.keys(right).length !== 1) throw new Error('div');
            left = pscale(left, rdiv([1, 1], c));
          } else left = pmul(left, right);
          continue;
        }
        if (next.t === 'num' || next.t === 'var' || next.t === '(') {
          left = pmul(left, parseFactor());
          continue;
        }
        break;
      }
      return left;
    }
    function parsePow(base) {
      if (!peek() || peek().t !== '^') return base;
      eat('^');
      const exp = eat('num');
      const n = Number(exp.v);
      if (!Number.isInteger(n) || n < 0 || n > 2) throw new Error('pow');
      let out = pconst([1, 1]);
      for (let k = 0; k < n; k += 1) out = pmul(out, base);
      return out;
    }
    function parseFactor() {
      return parsePow(parsePrimary());
    }
    function parsePrimary() {
      const next = peek();
      if (!next) throw new Error('end');
      if (next.t === '+') { eat(); return parsePrimary(); }
      if (next.t === '-') { eat(); return pneg(parsePrimary()); }
      if (next.t === 'num') {
        eat();
        if (next.v.split('.').length > 2) throw new Error('num');
        let value;
        if (next.v.includes('.')) {
          const bits = next.v.split('.');
          value = rat(Number(bits[0] + bits[1]), 10 ** bits[1].length);
        } else value = rat(Number(next.v), 1);
        return pconst(value);
      }
      if (next.t === 'var') {
        eat();
        return pvar(next.v);
      }
      if (next.t === '(') {
        eat();
        const inner = parseExpr();
        eat(')');
        return inner;
      }
      throw new Error('primary');
    }
    const poly = parseExpr();
    if (i !== tokens.length) throw new Error('tail');
    return poly;
  }

  function parsePiece(text) {
    const eq = text.indexOf('=');
    if (eq < 0) return parseTokens(tokenize(text));
    const left = parseTokens(tokenize(text.slice(0, eq)));
    const right = parseTokens(tokenize(text.slice(eq + 1)));
    return psub(left, right);
  }

  function inspect(poly) {
    const info = { x2: false, x: false, y: false, bad: false };
    Object.keys(poly).forEach((k) => {
      if (k === '2,0') info.x2 = true;
      else if (k === '1,0') info.x = true;
      else if (k === '0,1') info.y = true;
      else if (k !== '0,0') info.bad = true;
    });
    return info;
  }

  function solveLinear(poly, text, name) {
    const a = pget(poly, name === 'x' ? 1 : 0, name === 'y' ? 1 : 0);
    const k = pget(poly, 0, 0);
    if (rzero(a)) return null;
    const rhs = rneg(k);
    const value = rdiv(rhs, a);
    const steps = [pretty(text)];
    if (!(a[0] === a[1] && rhs[0] === value[0] && rhs[1] === value[1])) {
      steps.push(coeffVar(a, name) + ' = ' + rstr(rhs));
    }
    return {
      answer: name + ' = ' + rstr(value),
      steps,
      read: pretty(text)
    };
  }

  function factorTerm(root) {
    if (rzero(root)) return 'x';
    if (root[0] < 0) return '(x + ' + rstr(rat(-root[0], root[1])) + ')';
    return '(x − ' + rstr(root) + ')';
  }

  function solveQuad(poly, text) {
    if (!text.includes('=')) return null;
    const a = pget(poly, 2, 0);
    const b = pget(poly, 1, 0);
    const c = pget(poly, 0, 0);
    if (rzero(a)) return solveLinear(poly, text, 'x');
    const disc = rsub(rmul(b, b), rmul([4, 1], rmul(a, c)));
    const root = rsqrt(disc);
    if (!root) return null;
    const twoa = rmul([2, 1], a);
    const roots = [rdiv(radd(rneg(b), root), twoa), rdiv(rsub(rneg(b), root), twoa)]
      .sort((p, q) => rnum(p) - rnum(q));
    if (roots[0][0] === roots[1][0] && roots[0][1] === roots[1][1]) roots.pop();
    const answer = roots.map((item) => 'x = ' + rstr(item)).join(' or ');
    const steps = [pretty(text)];
    if ((a[0] === a[1] || a[0] === -a[1]) && roots.length === 2 && roots.every((item) => item[1] === 1)) {
      steps.push(factorTerm(roots[0]) + factorTerm(roots[1]) + ' = 0');
    }
    return { answer, steps, read: pretty(text) };
  }

  function solveSystem(p1, p2, t1, t2) {
    const i1 = inspect(p1);
    const i2 = inspect(p2);
    if (i1.bad || i2.bad || i1.x2 || i2.x2) return null;
    if (!(i1.x || i1.y) || !(i2.x || i2.y)) return null;
    const a1 = pget(p1, 1, 0);
    const b1 = pget(p1, 0, 1);
    const c1 = rneg(pget(p1, 0, 0));
    const a2 = pget(p2, 1, 0);
    const b2 = pget(p2, 0, 1);
    const c2 = rneg(pget(p2, 0, 0));
    const det = rsub(rmul(a1, b2), rmul(a2, b1));
    if (rzero(det)) return null;
    const x = rdiv(rsub(rmul(c1, b2), rmul(c2, b1)), det);
    const y = rdiv(rsub(rmul(a1, c2), rmul(a2, c1)), det);
    const steps = [pretty(t1), pretty(t2)];
    if (a1[0] === a2[0] && a1[1] === a2[1] && b1[0] === -b2[0] && b1[1] === b2[1]) {
      steps.push('Add them: ' + coeffVar(radd(a1, a2), 'x') + ' = ' + rstr(radd(c1, c2)));
    }
    return {
      answer: 'x = ' + rstr(x) + ', y = ' + rstr(y),
      steps,
      read: pretty(t1) + ' and ' + pretty(t2)
    };
  }

  function solveOne(poly, text) {
    const info = inspect(poly);
    if (info.bad) return null;
    const isEq = text.includes('=');
    if (info.x2) {
      if (info.y) return null;
      return solveQuad(poly, text);
    }
    if (info.x && info.y) return null;
    if (info.x || info.y) {
      if (!isEq) return null;
      return solveLinear(poly, text, info.x ? 'x' : 'y');
    }
    if (isEq) return null;
    return {
      answer: rstr(pget(poly, 0, 0)),
      steps: [],
      read: pretty(text)
    };
  }

  function solveText(raw) {
    try {
      if (!raw || !String(raw).trim()) return null;
      const norm = normalize(raw);
      const word = solveWord(norm);
      if (word) return word;
      let body = prepare(norm);
      body = body.replace(/[a-z]{2,}/gi, ' ');
      body = body.replace(/[^0-9xy+\-*/^=().\s]/gi, ' ');
      body = body.replace(/\s+/g, ' ').trim();
      if (!body) return null;
      const parts = splitEquations(body);
      if (!parts) return null;
      if (parts.length >= 2) {
        const solved = solveSystem(parsePiece(parts[0]), parsePiece(parts[1]), parts[0], parts[1]);
        if (solved) return solved;
      }
      return solveOne(parsePiece(parts[0]), parts[0]);
    } catch (err) {
      return null;
    }
  }

  return { solveText, normalize };
});
