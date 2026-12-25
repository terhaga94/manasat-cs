/*
 * pascal.js — مفسّر Pascal التعليمي للمتصفح
 * نقلٌ أمين من PascalInterpreter.java وPascalEditorActivity.java (تطبيق «منصة علوم الحاسوب»).
 *
 * الواجهة:
 *   window.PascalInterp.run(code, input) => { output, error }
 *     - output: كل ما طبعه البرنامج (نص، قد يكون فارغًا، ويشمل ما طُبع قبل الخطأ).
 *     - error:  null عند النجاح، وإلا رسالة عربية بسيطة مع رقم السطر إن أمكن.
 *     - input:  قيم الإدخال لـ Read/ReadLn مفصولة بمسافات/أسطر (قد تكون فارغة أو null).
 *   window.PascalExamples = [{ title, code, input }]   (input: قيم إدخال مقترحة للمثال)
 *   window.PascalCommands = [نصوص أزرار الأوامر]
 *   window.PascalCommandSnippets = [{ label, snippet }] (snippet يُدرج عند المؤشر، و| موضع المؤشر)
 *   window.PascalDefaultCode = الكود الافتراضي عند فتح المحرر
 *
 * ما يدعمه (كما الأصل):
 * - Program وConst وVar بأنواع Integer/Real/Char/String/Boolean.
 * - Write/WriteLn (مع تنسيق :العرض:المنازل اختياريًا) وRead/ReadLn من حقل المدخلات.
 * - إسناد := وعمليات + - * / div mod ومقارنات وand/or/not.
 * - If..Then..Else وCase..Of..End وحلقات For/While/Repeat.
 * - مصفوفات أحادية Array[1..n] Of نوع، قراءة وكتابة بالفهرس A[i].
 * - تعليقات { } و(* *)، وعدم حساسية لحالة الأحرف في الكلمات والمعرفات.
 * حدوده (برسالة عربية مهذبة): لا إجراءات/دوال معرفة من المستخدم،
 * ولا سجلات (Record)، ولا مؤشرات/قوائم متصلة (^).
 * حد خطوات التنفيذ 200000 خطوة، وحد الناتج 100000 حرف.
 */
(function (root) {
  'use strict';

  var MAX_STEPS = 200000;
  var MAX_OUTPUT = 100000;

  // ================================================================
  // الأخطاء
  // ================================================================

  function InterpError(message, line) {
    this.message = message;
    this.line = line || 0; // 0 = بدون رقم سطر
  }
  InterpError.prototype = Object.create(Error.prototype);
  InterpError.prototype.constructor = InterpError;
  InterpError.prototype.format = function () {
    if (this.line > 0) return 'خطأ في السطر ' + this.line + ': ' + this.message;
    return this.message;
  };

  function err(message, line) {
    return new InterpError(message, line);
  }

  function unsupported(what, line) {
    return new InterpError(what + ' غير مدعومة في هذا المفسر التعليمي المبسط بعد. '
      + 'جرّب كتابة البرنامج بدونها (مثلًا بمصفوفة ومتغير Top للمكدس).', line);
  }

  // Halt: إنهاء طبيعي للبرنامج
  function HaltSignal() {}

  // ================================================================
  // أدوات عددية بمحاكاة Java
  // ================================================================

  // (long) double في Java: قطع نحو الصفر، وتشبع عند الحدين، وNaN تصبح 0
  function javaLong(d) {
    if (isNaN(d)) return 0;
    if (d >= 9223372036854775808) return 9223372036854775807;
    if (d <= -9223372036854775808) return -9223372036854775808;
    return Math.trunc(d);
  }

  // طباعة عدد صحيح كاملًا دون صيغة أسية (مثل Long.toString)
  function intStr(v) {
    if (Number.isInteger(v)) return BigInt(v).toString();
    return String(v);
  }

  // تقريب نصف لأعلى على التمثيل العشري الأقصر، مثل String.format("%.Nf") في Java
  // (يختلف عن toFixed في حالات مثل 2.675 بمنزلتين: Java تعطي 2.68)
  function fmtFixed(v, dec) {
    if (isNaN(v)) return 'NaN';
    if (!isFinite(v)) return v > 0 ? 'Infinity' : '-Infinity';
    var sign = (v < 0 || (v === 0 && 1 / v === -Infinity)) ? '-' : '';
    var s = Math.abs(v).toString(); // أقصر تمثيل عشري، قد يكون أسيًا
    var exp = 0;
    var ePos = s.indexOf('e');
    if (ePos >= 0) {
      exp = parseInt(s.substring(ePos + 1), 10);
      s = s.substring(0, ePos);
    }
    var dotPos = s.indexOf('.');
    var digits, point; // point = عدد الأرقام قبل الفاصلة العشرية
    if (dotPos >= 0) {
      digits = s.substring(0, dotPos) + s.substring(dotPos + 1);
      point = dotPos + exp;
    } else {
      digits = s;
      point = s.length + exp;
    }
    // إزالة أصفار بادئة مع ضبط موضع الفاصلة
    var lead = 0;
    while (lead < digits.length - 1 && digits[lead] === '0') lead++;
    if (lead > 0) { digits = digits.substring(lead); point -= lead; }
    if (digits === '0') point = 1;

    // التقريب عند dec منازل بعد الفاصلة (نصف لأعلى)
    var keep = point + dec; // عدد الأرقام المحتفظ بها من بداية digits
    if (keep < 0) {
      digits = '0';
      point = 1;
    } else if (keep < digits.length) {
      var roundUp = digits[keep] >= '5';
      digits = digits.substring(0, keep);
      if (digits === '') { digits = '0'; point = 1; }
      if (roundUp) {
        var arr = digits.split('');
        var i = arr.length - 1;
        while (i >= 0 && arr[i] === '9') { arr[i] = '0'; i--; }
        if (i < 0) { arr.unshift('1'); point++; }
        else arr[i] = String.fromCharCode(arr[i].charCodeAt(0) + 1);
        digits = arr.join('');
      }
    }
    // بناء النص: جزء صحيح ثم فاصلة ثم dec منازل
    var intPart, fracPart = '';
    if (point <= 0) {
      intPart = '0';
      fracPart = zeros(-point) + digits;
    } else if (point >= digits.length) {
      intPart = digits + zeros(point - digits.length);
    } else {
      intPart = digits.substring(0, point);
      fracPart = digits.substring(point);
    }
    while (fracPart.length < dec) fracPart += '0';
    fracPart = fracPart.substring(0, dec);
    return sign + intPart + (dec > 0 ? '.' + fracPart : '');
  }

  function zeros(n) {
    var s = '';
    while (s.length < n) s += '0';
    return s;
  }

  // Double.parseDouble في Java (بدون صيغة hex float النادرة)
  function parseJavaDouble(tok) {
    var t = tok.replace(/^[\x00-\x20]+|[\x00-\x20]+$/g, '');
    var m = /^([+-]?)(NaN|Infinity)[dDfF]?$/.exec(t);
    if (m) {
      if (m[2] === 'NaN') return NaN;
      return m[1] === '-' ? -Infinity : Infinity;
    }
    if (!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?[dDfF]?$/.test(t)) return null;
    return Number(t.replace(/[dDfF]$/, ''));
  }

  // String.trim في Java: يحذف ما هو <= U+0020 فقط
  function javaTrim(s) {
    return s.replace(/^[\x00-\x20]+|[\x00-\x20]+$/g, '');
  }

  // ================================================================
  // الأنواع والقيم
  // ================================================================

  var Kind = { INT: 'INT', REAL: 'REAL', CHAR: 'CHAR', STRING: 'STRING', BOOL: 'BOOL' };

  function Value(kind, i, d, s) {
    this.kind = kind;
    this.i = i; // INT وCHAR (رمز الحرف) وBOOL (0/1)
    this.d = d; // REAL
    this.s = s; // STRING
  }
  Value.ofInt = function (v) { return new Value(Kind.INT, v, v, null); };
  Value.ofReal = function (v) { return new Value(Kind.REAL, javaLong(v), v, null); };
  Value.ofChar = function (code) { return new Value(Kind.CHAR, code, code, null); };
  Value.ofString = function (v) { return new Value(Kind.STRING, 0, 0, v == null ? '' : v); };
  Value.ofBool = function (v) { return new Value(Kind.BOOL, v ? 1 : 0, v ? 1 : 0, null); };
  Value.defaultOf = function (k) {
    switch (k) {
      case Kind.REAL: return Value.ofReal(0);
      case Kind.CHAR: return Value.ofChar(0);
      case Kind.STRING: return Value.ofString('');
      case Kind.BOOL: return Value.ofBool(false);
      default: return Value.ofInt(0);
    }
  };
  Value.prototype.isNumeric = function () { return this.kind === Kind.INT || this.kind === Kind.REAL; };
  Value.prototype.isReal = function () { return this.kind === Kind.REAL; };
  Value.prototype.isText = function () { return this.kind === Kind.STRING || this.kind === Kind.CHAR; };
  Value.prototype.toDouble = function () { return this.kind === Kind.REAL ? this.d : this.i; };
  Value.prototype.toLong = function () { return this.kind === Kind.REAL ? javaLong(this.d) : this.i; };
  Value.prototype.truthy = function () { return this.kind === Kind.REAL ? this.d !== 0 : this.i !== 0; };
  Value.prototype.text = function () {
    if (this.kind === Kind.STRING) return this.s;
    if (this.kind === Kind.CHAR) return this.i === 0 ? '' : String.fromCharCode(this.i);
    return this.format();
  };

  // تحويل القيمة إلى نوع المتغير عند الإسناد/التصريح (بتساهل تعليمي)
  Value.prototype.convertTo = function (target, line) {
    switch (target) {
      case Kind.INT:
        if (this.isText() || this.kind === Kind.BOOL) {
          if (this.kind === Kind.BOOL) return Value.ofInt(this.i);
          throw err('لا يمكن إسناد نص إلى متغير عددي (Integer).', line);
        }
        return Value.ofInt(this.toLong());
      case Kind.REAL:
        if (!this.isNumeric()) throw err('لا يمكن إسناد نص إلى متغير عددي (Real).', line);
        return Value.ofReal(this.toDouble());
      case Kind.CHAR:
        if (this.kind === Kind.STRING) return Value.ofChar(this.s.length === 0 ? 0 : this.s.charCodeAt(0));
        if (this.kind === Kind.CHAR) return this;
        return Value.ofChar(this.toLong());
      case Kind.STRING:
        return Value.ofString(this.format());
      case Kind.BOOL:
        if (this.kind === Kind.STRING) {
          return Value.ofBool(this.s.toLowerCase() === 'true' || this.s === '1');
        }
        return Value.ofBool(this.truthy());
      default: return this;
    }
  };

  // الصورة التي تُطبع بها القيمة في Write/WriteLn
  Value.prototype.format = function () {
    switch (this.kind) {
      case Kind.INT: return intStr(this.i);
      case Kind.BOOL: return this.i !== 0 ? 'TRUE' : 'FALSE';
      case Kind.CHAR: return this.i === 0 ? '' : String.fromCharCode(this.i);
      case Kind.STRING: return this.s;
      case Kind.REAL: return formatReal(this.d);
      default: return '';
    }
  };

  function formatReal(v) {
    if (isNaN(v)) return 'nan';
    if (!isFinite(v)) return v > 0 ? 'inf' : '-inf';
    // قيمة صحيحة: تطبع بدون كسور (32.0 -> 32)
    if (v === Math.floor(v) && Math.abs(v) < 1e15) {
      return intStr(javaLong(v));
    }
    var txt = fmtFixed(v, 10);
    var end = txt.length;
    while (end > 0 && txt[end - 1] === '0') end--;
    if (end > 0 && txt[end - 1] === '.') end--;
    return txt.substring(0, end);
  }

  function Var(displayName, type, isConst, value, lo, hi) {
    this.displayName = displayName; // الاسم كما كتبه الطالب أول مرة (للرسائل)
    this.type = type;               // نوع المتغير أو نوع عنصر المصفوفة
    this.isConst = isConst;
    this.isArray = lo !== undefined;
    this.lo = this.isArray ? lo : 0;   // أول فهرس للمصفوفة
    this.hi = this.isArray ? hi : -1;  // آخر فهرس للمصفوفة
    this.value = this.isArray ? null : value;
    this.items = null;
    if (this.isArray) {
      this.items = [];
      for (var k = lo; k <= hi; k++) this.items.push(Value.defaultOf(type));
    }
  }
  Var.prototype.slot = function (index, line) {
    if (index < this.lo || index > this.hi) {
      throw err('الفهرس ' + intStr(index) + ' خارج حدود المصفوفة «' + this.displayName
        + '» (من ' + this.lo + ' إلى ' + this.hi + '). راجع قيمة الفهرس.', line);
    }
    return index - this.lo;
  };
  Var.prototype.get = function (index, line) {
    return this.items[this.slot(index, line)];
  };
  Var.prototype.set = function (index, v, line) {
    this.items[this.slot(index, line)] = v.convertTo(this.type, line);
  };

  // ================================================================
  // المحلل المعجمي (Lexer)
  // ================================================================

  var Tok = { IDENT: 'IDENT', INT_LIT: 'INT_LIT', REAL_LIT: 'REAL_LIT', STRING_LIT: 'STRING_LIT', SYMBOL: 'SYMBOL', EOF: 'EOF' };

  function Token(type, text, original, line) {
    this.type = type;
    this.text = text; // المعرفات بحروف صغيرة (باسكال لا يفرق)، وoriginal للعرض
    this.original = original;
    this.line = line;
  }
  Token.prototype.isSym = function (s) { return this.type === Tok.SYMBOL && this.text === s; };
  Token.prototype.isKw = function (s) { return this.type === Tok.IDENT && this.text === s; };
  Token.prototype.describe = function () {
    if (this.type === Tok.EOF) return 'نهاية البرنامج';
    if (this.type === Tok.STRING_LIT) return "النص '" + this.text + "'";
    return '«' + this.original + '»';
  };

  var LETTER = /[\p{L}]/u;          // Character.isLetter
  var LETTER_DIGIT = /[\p{L}\p{Nd}]/u; // Character.isLetterOrDigit

  function Lexer(src) {
    this.src = src;
    this.pos = 0;
    this.line = 1;
  }

  Lexer.prototype.tokenize = function () {
    var out = [];
    while (true) {
      this.skipSpaceAndComments();
      if (this.pos >= this.src.length) break;
      var c = this.src[this.pos];
      var tokLine = this.line;
      if (LETTER.test(c) || c === '_') {
        var start = this.pos;
        while (this.pos < this.src.length) {
          var ch = this.src[this.pos];
          if (LETTER_DIGIT.test(ch) || ch === '_') this.pos++;
          else break;
        }
        var word = this.src.substring(start, this.pos);
        out.push(new Token(Tok.IDENT, word.toLowerCase(), word, tokLine));
      } else if (c >= '0' && c <= '9') {
        out.push(this.readNumber(tokLine));
      } else if (c === "'") {
        var s = this.readString(tokLine);
        out.push(new Token(Tok.STRING_LIT, s, "'" + s + "'", tokLine));
      } else if (c === '"') {
        // تساهل: بعض الطلاب يكتبون النص بعلامتين مزدوجتين كما في C++
        var s2 = this.readDoubleQuoted(tokLine);
        out.push(new Token(Tok.STRING_LIT, s2, '"' + s2 + '"', tokLine));
      } else {
        out.push(this.readSymbol(tokLine));
      }
    }
    out.push(new Token(Tok.EOF, '', '', this.line));
    return out;
  };

  Lexer.prototype.skipSpaceAndComments = function () {
    while (this.pos < this.src.length) {
      var c = this.src[this.pos];
      if (c === '\n') { this.line++; this.pos++; }
      else if (c === ' ' || c === '\t' || c === '\r' || c === '\f') { this.pos++; }
      else if (c === '{') {
        var startLine = this.line;
        this.pos++;
        var closed = false;
        while (this.pos < this.src.length) {
          if (this.src[this.pos] === '\n') this.line++;
          if (this.src[this.pos] === '}') { this.pos++; closed = true; break; }
          this.pos++;
        }
        if (!closed) throw err('التعليق { غير مغلق. أضف } في نهايته.', startLine);
      } else if (c === '(' && this.pos + 1 < this.src.length && this.src[this.pos + 1] === '*') {
        var startLine2 = this.line;
        this.pos += 2;
        var closed2 = false;
        while (this.pos < this.src.length) {
          if (this.src[this.pos] === '\n') this.line++;
          if (this.src[this.pos] === '*' && this.pos + 1 < this.src.length
              && this.src[this.pos + 1] === ')') {
            this.pos += 2;
            closed2 = true;
            break;
          }
          this.pos++;
        }
        if (!closed2) throw err('التعليق (* غير مغلق. أضف *) في نهايته.', startLine2);
      } else {
        break;
      }
    }
  };

  Lexer.prototype.readNumber = function (tokLine) {
    var start = this.pos;
    var isReal = false;
    while (this.pos < this.src.length && isDigit(this.src[this.pos])) this.pos++;
    // النقطة العشرية فقط إذا تبعها رقم، حتى لا نلتهم مدى المصفوفة 1..10
    if (this.pos < this.src.length && this.src[this.pos] === '.'
        && this.pos + 1 < this.src.length && isDigit(this.src[this.pos + 1])) {
      isReal = true;
      this.pos++;
      while (this.pos < this.src.length && isDigit(this.src[this.pos])) this.pos++;
    }
    if (this.pos < this.src.length && (this.src[this.pos] === 'e' || this.src[this.pos] === 'E')) {
      var save = this.pos;
      this.pos++;
      if (this.pos < this.src.length && (this.src[this.pos] === '+' || this.src[this.pos] === '-')) this.pos++;
      if (this.pos < this.src.length && isDigit(this.src[this.pos])) {
        isReal = true;
        while (this.pos < this.src.length && isDigit(this.src[this.pos])) this.pos++;
      } else {
        this.pos = save;
      }
    }
    var text = this.src.substring(start, this.pos);
    return new Token(isReal ? Tok.REAL_LIT : Tok.INT_LIT, text, text, tokLine);
  };

  function isDigit(c) { return c >= '0' && c <= '9'; }

  Lexer.prototype.readString = function (tokLine) {
    this.pos++; // '
    var sb = '';
    while (this.pos < this.src.length) {
      var c = this.src[this.pos];
      if (c === "'") {
        // '' داخل النص تعني علامة اقتباس واحدة
        if (this.pos + 1 < this.src.length && this.src[this.pos + 1] === "'") {
          sb += "'";
          this.pos += 2;
          continue;
        }
        this.pos++;
        return sb;
      }
      if (c === '\n') break;
      sb += c;
      this.pos++;
    }
    throw err("النص غير مغلق. أضف علامة ' في نهايته.", tokLine);
  };

  Lexer.prototype.readDoubleQuoted = function (tokLine) {
    this.pos++; // "
    var sb = '';
    while (this.pos < this.src.length) {
      var c = this.src[this.pos];
      if (c === '"') { this.pos++; return sb; }
      if (c === '\n') break;
      sb += c;
      this.pos++;
    }
    throw err("النص غير مغلق. في باسكال نكتب النص بين علامتين مفردتين مثل 'Hello'.", tokLine);
  };

  Lexer.prototype.readSymbol = function (tokLine) {
    var multi = [':=', '<=', '>=', '<>', '..'];
    for (var k = 0; k < multi.length; k++) {
      if (this.src.startsWith(multi[k], this.pos)) {
        this.pos += multi[k].length;
        return new Token(Tok.SYMBOL, multi[k], multi[k], tokLine);
      }
    }
    var c = this.src[this.pos];
    if ('+-*/=<>:;,()[]^.'.indexOf(c) >= 0) {
      this.pos++;
      return new Token(Tok.SYMBOL, c, c, tokLine);
    }
    throw err('رمز غير مفهوم: «' + c + '». راجع هذا الموضع في الكود.', tokLine);
  };

  // ================================================================
  // المحلل النحوي (Parser)
  // التعبير Expr والجملة Stmt دالتان تأخذان المنفذ: expr(it) => Value ، stmt(it)
  // ================================================================

  function Parser(tokens) {
    this.tokens = tokens;
    this.idx = 0;
  }
  Parser.prototype.peek = function () { return this.tokens[Math.min(this.idx, this.tokens.length - 1)]; };
  Parser.prototype.peekAt = function (ahead) {
    return this.tokens[Math.min(this.idx + ahead, this.tokens.length - 1)];
  };
  Parser.prototype.next = function () {
    var t = this.peek();
    if (this.idx < this.tokens.length - 1) this.idx++;
    return t;
  };
  Parser.prototype.atEof = function () { return this.peek().type === Tok.EOF; };
  Parser.prototype.matchSym = function (s) {
    if (this.peek().isSym(s)) { this.next(); return true; }
    return false;
  };
  Parser.prototype.matchKw = function (s) {
    if (this.peek().isKw(s)) { this.next(); return true; }
    return false;
  };
  Parser.prototype.expectSym = function (s, message) {
    if (!this.matchSym(s)) {
      var t = this.peek();
      throw err(message + ' (وجدت ' + t.describe() + ' بدلًا من ذلك).', t.line);
    }
  };
  Parser.prototype.expectKw = function (s, message) {
    if (!this.matchKw(s)) {
      var t = this.peek();
      throw err(message + ' (وجدت ' + t.describe() + ' بدلًا من ذلك).', t.line);
    }
  };

  var KEYWORDS = {};
  ('program uses const var begin end if then else case of for to downto do while '
    + 'repeat until div mod and or not array procedure function record type label '
    + 'goto in nil set file object class packed xor shl shr').split(' ')
    .forEach(function (w) { KEYWORDS[w] = true; });

  Parser.prototype.isKeyword = function (w) { return KEYWORDS[w] === true; };

  // يتحقق من كلمات غير مدعومة ويعطي رسالة مهذبة
  Parser.prototype.checkUnsupported = function (t) {
    if (t.isSym('^')) {
      throw unsupported('المؤشرات (^) والقوائم المتصلة', t.line);
    }
    if (t.type !== Tok.IDENT) return;
    switch (t.text) {
      case 'procedure':
        throw unsupported('الإجراءات المعرفة من المستخدم (Procedure)', t.line);
      case 'function':
        throw unsupported('الدوال المعرفة من المستخدم (Function)', t.line);
      case 'record':
        throw unsupported('السجلات (Record)', t.line);
      case 'pointer':
        throw unsupported('المؤشرات (Pointer) والقوائم المتصلة', t.line);
      case 'file':
        throw unsupported('الملفات (File)', t.line);
      case 'set':
        throw unsupported('المجموعات (Set)', t.line);
      case 'object': case 'class':
        throw unsupported('الكائنات والكلاسات', t.line);
      case 'goto': case 'label':
        throw unsupported('القفز بـ Goto', t.line);
      default:
        break;
    }
  };

  // ---------- البرنامج كله ----------

  Parser.prototype.parseProgram = function () {
    var program = { declarations: [], mainBody: null };

    // Program Name;
    if (this.matchKw('program')) {
      var name = this.peek();
      if (name.type !== Tok.IDENT) {
        throw err('بعد Program نكتب اسم البرنامج، مثل: Program First;', name.line);
      }
      this.next();
      // قد توجد قائمة ملفات بين قوسين: Program X(Input, Output);
      if (this.peek().isSym('(')) this.skipParenthesized();
      this.matchSym(';');
    }
    // Uses Crt; نتجاهلها
    if (this.matchKw('uses')) {
      while (!this.atEof() && !this.peek().isSym(';')) this.next();
      this.matchSym(';');
    }

    // أقسام Const / Var (بأي ترتيب وتكرار) حتى Begin
    while (true) {
      var t = this.peek();
      this.checkUnsupported(t);
      if (t.isKw('const')) {
        this.next();
        this.parseConstSection(program);
      } else if (t.isKw('var')) {
        this.next();
        this.parseVarSection(program);
      } else if (t.isKw('type')) {
        throw unsupported('تعريف أنواع جديدة (Type)', t.line);
      } else {
        break;
      }
    }

    if (!this.peek().isKw('begin')) {
      var t2 = this.peek();
      this.checkUnsupported(t2);
      throw err('يبدو أن كلمة Begin ناقصة. هيكل البرنامج: Program ثم Var ثم '
        + 'Begin ثم الأوامر ثم End. (وجدت ' + t2.describe() + ')', t2.line);
    }
    program.mainBody = this.parseBeginEnd();
    this.matchSym('.'); // النقطة الختامية (نتسامح مع نسيانها)
    return program;
  };

  Parser.prototype.skipParenthesized = function () {
    this.expectSym('(', 'يبدو أن القوس ( ناقص.');
    var depth = 1;
    while (!this.atEof() && depth > 0) {
      var t = this.next();
      if (t.isSym('(')) depth++;
      else if (t.isSym(')')) depth--;
    }
    if (depth > 0) throw err('القوس ( غير مغلق. أضف ) لإغلاقه.', this.peek().line);
  };

  // ---------- التصريحات ----------

  Parser.prototype.parseConstSection = function (program) {
    var any = false;
    while (this.peek().type === Tok.IDENT && !this.isKeyword(this.peek().text)) {
      any = true;
      var name = this.next();
      // ثابت مكتوب النوع: Const Pi: Real = 3.14;
      var typedKind = null;
      if (this.matchSym(':')) typedKind = this.parseScalarType();
      this.expectSym('=', 'بعد اسم الثابت «' + name.original + '» نكتب = ثم قيمته، '
        + 'مثل: Const Pi = 3.14;');
      var value = this.parseExpression();
      this.matchSym(';');
      (function (name, typedKind, value) {
        program.declarations.push(function (it) {
          var v = value(it);
          if (typedKind !== null) v = v.convertTo(typedKind, name.line);
          it.declare(name.text, new Var(name.original, v.kind, true, v), name.line);
        });
      })(name, typedKind, value);
    }
    if (!any) {
      throw err('بعد Const نكتب اسم الثابت وقيمته، مثل: Const Pi = 3.14;', this.peek().line);
    }
  };

  Parser.prototype.parseVarSection = function (program) {
    var any = false;
    while (this.peek().type === Tok.IDENT && !this.isKeyword(this.peek().text)) {
      any = true;
      var names = [this.next()];
      while (this.matchSym(',')) {
        var n = this.peek();
        if (n.type !== Tok.IDENT || this.isKeyword(n.text)) {
          throw err('كنت أتوقع اسم متغير بعد الفاصلة، لكن وجدت ' + n.describe() + '.', n.line);
        }
        names.push(this.next());
      }
      this.expectSym(':', 'بعد أسماء المتغيرات نكتب : ثم النوع، مثل: Var X: Integer;');
      this.parseVarType(program, names);
      this.matchSym(';');
    }
    if (!any) {
      throw err('بعد Var نكتب المتغيرات وأنواعها، مثل: Var X, Y: Integer;', this.peek().line);
    }
  };

  // نوع متغير: نوع بسيط أو Array[lo..hi] Of نوع بسيط
  Parser.prototype.parseVarType = function (program, names) {
    this.matchKw('packed');
    var t = this.peek();
    this.checkUnsupported(t);
    if (t.isKw('array')) {
      this.next();
      this.expectSym('[', 'بعد Array نكتب حدود المصفوفة بين [ ]، مثل: Array[1..10] Of Integer');
      var loExpr = this.parseExpression();
      if (!this.matchSym('..')) {
        throw err('حدود المصفوفة تُكتب بنقطتين بين البداية والنهاية، '
          + 'مثل: Array[1..10] Of Integer', this.peek().line);
      }
      var hiExpr = this.parseExpression();
      if (this.peek().isSym(',')) {
        throw unsupported('المصفوفات متعددة الأبعاد', this.peek().line);
      }
      this.expectSym(']', 'يبدو أن القوس ] ناقص بعد حدود المصفوفة.');
      this.expectKw('of', 'بعد حدود المصفوفة نكتب Of ثم نوع العناصر، '
        + 'مثل: Array[1..10] Of Integer');
      var elem = this.parseScalarType();
      program.declarations.push(function (it) {
        var lo = loExpr(it).toLong();
        var hi = hiExpr(it).toLong();
        if (hi < lo) {
          throw err('حدود المصفوفة مقلوبة: البداية ' + intStr(lo)
            + ' أكبر من النهاية ' + intStr(hi) + '.', t.line);
        }
        if (hi - lo + 1 > 100000) {
          throw err('المصفوفة كبيرة جدًا. صغّر حدودها.', t.line);
        }
        names.forEach(function (n) {
          it.declare(n.text, new Var(n.original, elem, false, null, lo, hi), n.line);
        });
      });
      return;
    }
    // مدى فرعي مثل Var X: 1..10; نعامله كعدد صحيح
    if (t.type === Tok.INT_LIT && this.peekAt(1).isSym('..')) {
      this.next(); this.next(); this.next();
      names.forEach(function (n) {
        program.declarations.push(function (it) {
          it.declare(n.text, new Var(n.original, Kind.INT, false, Value.defaultOf(Kind.INT)), n.line);
        });
      });
      return;
    }
    var kind = this.parseScalarType();
    names.forEach(function (n) {
      program.declarations.push(function (it) {
        it.declare(n.text, new Var(n.original, kind, false, Value.defaultOf(kind)), n.line);
      });
    });
  };

  Parser.prototype.parseScalarType = function () {
    var t = this.peek();
    this.checkUnsupported(t);
    if (t.type === Tok.IDENT) {
      switch (t.text) {
        case 'integer': case 'byte': case 'word': case 'longint':
        case 'shortint': case 'smallint': case 'cardinal':
          this.next(); return Kind.INT;
        case 'real': case 'single': case 'double': case 'extended':
          this.next(); return Kind.REAL;
        case 'char':
          this.next(); return Kind.CHAR;
        case 'string':
          this.next();
          if (this.matchSym('[')) { // String[20]
            if (this.peek().type === Tok.INT_LIT) this.next();
            this.expectSym(']', 'يبدو أن القوس ] ناقص بعد طول النص.');
          }
          return Kind.STRING;
        case 'boolean':
          this.next(); return Kind.BOOL;
        default:
          break;
      }
    }
    throw err('نوع غير معروف: ' + t.describe()
      + '. الأنواع المدعومة: Integer وReal وChar وString وBoolean '
      + 'وArray[..] Of نوع.', t.line);
  };

  // ---------- الجمل ----------

  // Begin جمل End — الفاصلة المنقوطة فاصلة بين الجمل ونتسامح مع نسيانها
  Parser.prototype.parseBeginEnd = function () {
    var begin = this.peek();
    this.expectKw('begin', 'يبدو أن كلمة Begin ناقصة.');
    var body = this.parseStatementList(['end']);
    if (!this.matchKw('end')) {
      throw err('كلمة End ناقصة لإغلاق Begin التي في السطر ' + begin.line + '.', this.peek().line);
    }
    return function (it) {
      body.forEach(function (s) {
        it.tick(begin.line);
        s(it);
      });
    };
  };

  // قائمة جمل مفصولة بفواصل منقوطة حتى كلمة الإنهاء (end/until/else)
  Parser.prototype.parseStatementList = function (terminators) {
    var body = [];
    while (true) {
      while (this.matchSym(';')) { /* جمل فارغة */ }
      var t = this.peek();
      if (t.type === Tok.EOF) break;
      var stop = false;
      for (var k = 0; k < terminators.length; k++) {
        if (t.isKw(terminators[k])) { stop = true; break; }
      }
      if (stop) break;
      body.push(this.parseStatement());
      // الفاصلة المنقوطة فاصلة: إن وُجدت نستهلكها، وإن نُسيت نكمل
      this.matchSym(';');
    }
    return body;
  };

  Parser.prototype.parseStatement = function () {
    var t = this.peek();
    this.checkUnsupported(t);
    if (t.isSym('^')) throw unsupported('المؤشرات (^) والقوائم المتصلة', t.line);
    if (t.isKw('begin')) return this.parseBeginEnd();
    if (t.isKw('if')) return this.parseIf();
    if (t.isKw('case')) return this.parseCase();
    if (t.isKw('for')) return this.parseFor();
    if (t.isKw('while')) return this.parseWhile();
    if (t.isKw('repeat')) return this.parseRepeat();
    if (t.isKw('write') || t.isKw('writeln')) return this.parseWrite();
    if (t.isKw('read') || t.isKw('readln')) return this.parseRead();
    if (t.type === Tok.IDENT && !this.isKeyword(t.text)) {
      // إجراءات جاهزة بسيطة
      if (t.isKw('clrscr') || t.isKw('delay') || t.isKw('textcolor')
          || t.isKw('textbackground') || t.isKw('gotoxy')) {
        this.next();
        if (this.peek().isSym('(')) this.skipParenthesized();
        return function () {};
      }
      if (t.isKw('inc') || t.isKw('dec')) return this.parseIncDec();
      if (t.isKw('halt')) {
        this.next();
        if (this.peek().isSym('(')) this.skipParenthesized();
        return function () { throw new HaltSignal(); };
      }
      return this.parseAssignmentOrCall();
    }
    throw err('لم أفهم هذه الجملة: ' + t.describe()
      + '. راجع الكود حول هذا الموضع (قد تكون فاصلة منقوطة ناقصة قبلها).', t.line);
  };

  Parser.prototype.parseAssignmentOrCall = function () {
    var name = this.next(); // اسم المتغير
    var target = { name: name.text, display: name.original, index: null, line: name.line };
    if (this.matchSym('[')) {
      target.index = this.parseExpression();
      if (this.peek().isSym(',')) {
        throw unsupported('المصفوفات متعددة الأبعاد', this.peek().line);
      }
      this.expectSym(']', 'يبدو أن القوس ] ناقص بعد فهرس المصفوفة.');
    }
    if (this.peek().isSym('^')) {
      throw unsupported('المؤشرات (^) والقوائم المتصلة', this.peek().line);
    }
    if (this.matchSym(':=')) {
      var value = this.parseExpression();
      return function (it) { it.assign(target, value(it)); };
    }
    if (this.peek().isSym('=')) {
      throw err('الإسناد في باسكال يُكتب := وليس =. اكتب: '
        + name.original + ' := ...', this.peek().line);
    }
    if (this.peek().isSym('(')) {
      throw err('لا أعرف إجراءً باسم «' + name.original + '». '
        + 'الإجراءات المعرفة من المستخدم غير مدعومة في هذا المفسر المبسط.', name.line);
    }
    throw err('كنت أتوقع := بعد «' + name.original
      + '» لإسناد قيمة له، لكن وجدت ' + this.peek().describe() + '.', this.peek().line);
  };

  Parser.prototype.parseIncDec = function () {
    var kw = this.next(); // inc / dec
    this.expectSym('(', 'بعد ' + kw.original + ' نكتب ( ثم اسم المتغير.');
    var target = this.parseTarget();
    var amount = null;
    if (this.matchSym(',')) amount = this.parseExpression();
    this.expectSym(')', 'يبدو أن القوس ) ناقص بعد ' + kw.original + '.');
    var sign = kw.isKw('inc') ? 1 : -1;
    return function (it) {
      var by = amount === null ? 1 : amount(it).toLong();
      var cur = it.readTarget(target);
      it.assign(target, Value.ofInt(cur.toLong() + sign * by));
    };
  };

  Parser.prototype.parseTarget = function () {
    var name = this.peek();
    if (name.type !== Tok.IDENT || this.isKeyword(name.text)) {
      throw err('كنت أتوقع اسم متغير، لكن وجدت ' + name.describe() + '.', name.line);
    }
    this.next();
    var target = { name: name.text, display: name.original, index: null, line: name.line };
    if (this.matchSym('[')) {
      target.index = this.parseExpression();
      this.expectSym(']', 'يبدو أن القوس ] ناقص بعد فهرس المصفوفة.');
    }
    return target;
  };

  Parser.prototype.parseIf = function () {
    var kw = this.next(); // if
    var cond = this.parseExpression();
    this.expectKw('then', "بعد شرط If نكتب Then، مثل: If X > 0 Then WriteLn('Positive');");
    var thenBranch = this.parseStatement();
    // تساهل مع فاصلة منقوطة قبل Else (خطأ شائع عند الطلاب)
    if (this.peek().isSym(';') && this.peekAt(1).isKw('else')) this.next();
    var elseBranch = null;
    if (this.matchKw('else')) {
      elseBranch = this.parseStatement();
    }
    return function (it) {
      it.tick(kw.line);
      if (cond(it).truthy()) thenBranch(it);
      else if (elseBranch !== null) elseBranch(it);
    };
  };

  Parser.prototype.parseCase = function () {
    var kw = this.next(); // case
    var selector = this.parseExpression();
    this.expectKw('of', "بعد قيمة Case نكتب Of، مثل: Case X Of 1: WriteLn('One'); End;");
    var branches = [];
    var elseBody = null;
    while (true) {
      while (this.matchSym(';')) { }
      var t = this.peek();
      if (t.isKw('end') || t.type === Tok.EOF) break;
      if (t.isKw('else') || t.isKw('otherwise')) {
        this.next();
        elseBody = this.parseStatementList(['end']);
        break;
      }
      var branch = { labels: [], body: null }; // كل عنصر [قيمة] أو [من، إلى]
      while (true) {
        var first = this.parseCaseLabel();
        if (this.matchSym('..')) {
          var second = this.parseCaseLabel();
          branch.labels.push([first, second]);
        } else {
          branch.labels.push([first]);
        }
        if (!this.matchSym(',')) break;
      }
      this.expectSym(':', 'بعد قيمة الحالة في Case نكتب : ثم الجملة.');
      branch.body = this.parseStatement();
      branches.push(branch);
      this.matchSym(';');
    }
    if (!this.matchKw('end')) {
      throw err('كلمة End ناقصة لإغلاق Case التي في السطر ' + kw.line + '.', this.peek().line);
    }
    return function (it) {
      it.tick(kw.line);
      var v = selector(it);
      for (var b = 0; b < branches.length; b++) {
        var labels = branches[b].labels;
        for (var l = 0; l < labels.length; l++) {
          var label = labels[l];
          var hit;
          if (label.length === 1) {
            hit = valuesEqual(v, label[0](it));
          } else {
            var lo = label[0](it);
            var hi = label[1](it);
            hit = compareValues(v, lo, kw.line) >= 0
              && compareValues(v, hi, kw.line) <= 0;
          }
          if (hit) {
            branches[b].body(it);
            return;
          }
        }
      }
      if (elseBody !== null) {
        elseBody.forEach(function (s) { s(it); });
      }
    };
  };

  Parser.prototype.parseCaseLabel = function () {
    // قيمة ثابتة: عدد (قد يكون سالبًا) أو حرف/نص أو ثابت معرف
    var t = this.peek();
    if (t.isSym('-') || t.isSym('+')) {
      this.next();
      var inner = this.parseCaseLabel();
      var neg = t.isSym('-');
      return function (it) {
        var v = inner(it);
        if (!neg) return v;
        return v.isReal() ? Value.ofReal(-v.toDouble()) : Value.ofInt(-v.toLong());
      };
    }
    if (t.type === Tok.INT_LIT || t.type === Tok.REAL_LIT || t.type === Tok.STRING_LIT
        || (t.type === Tok.IDENT && !this.isKeyword(t.text))) {
      return this.parseFactor();
    }
    throw err("قيمة الحالة في Case يجب أن تكون ثابتًا مثل 1 أو 'A'، لكن وجدت "
      + t.describe() + '.', t.line);
  };

  Parser.prototype.parseFor = function () {
    var kw = this.next(); // for
    var target = this.parseTarget();
    if (target.index !== null) {
      throw err('متغير حلقة For يجب أن يكون متغيرًا عاديًا لا عنصر مصفوفة.', target.line);
    }
    if (!this.matchSym(':=')) {
      throw err('حلقة For تبدأ بإسناد قيمة البداية، مثل: For I := 1 To 10 Do ...', this.peek().line);
    }
    var from = this.parseExpression();
    var down;
    if (this.matchKw('to')) down = false;
    else if (this.matchKw('downto')) down = true;
    else {
      throw err('في حلقة For نكتب To (تصاعدي) أو DownTo (تنازلي) بعد قيمة البداية.', this.peek().line);
    }
    var to = this.parseExpression();
    this.expectKw('do', 'بعد نهاية حلقة For نكتب Do ثم جملة الحلقة.');
    var body = this.parseStatement();
    return function (it) {
      var start = from(it).toLong();
      var end = to(it).toLong();
      it.assign(target, Value.ofInt(start));
      var i = start;
      while (down ? i >= end : i <= end) {
        it.tick(kw.line);
        it.assign(target, Value.ofInt(i));
        body(it);
        // قد يغير الجسم متغير الحلقة؛ نكمل من قيمته الحالية
        i = it.readTarget(target).toLong() + (down ? -1 : 1);
      }
    };
  };

  Parser.prototype.parseWhile = function () {
    var kw = this.next(); // while
    var cond = this.parseExpression();
    this.expectKw('do', 'بعد شرط While نكتب Do ثم جملة الحلقة.');
    var body = this.parseStatement();
    return function (it) {
      while (true) {
        it.tick(kw.line);
        if (!cond(it).truthy()) break;
        body(it);
      }
    };
  };

  Parser.prototype.parseRepeat = function () {
    var kw = this.next(); // repeat
    var body = this.parseStatementList(['until']);
    if (!this.matchKw('until')) {
      throw err('حلقة Repeat تحتاج Until ثم الشرط في نهايتها.', this.peek().line);
    }
    var cond = this.parseExpression();
    return function (it) {
      while (true) {
        it.tick(kw.line);
        body.forEach(function (s) { s(it); });
        if (cond(it).truthy()) break;
      }
    };
  };

  Parser.prototype.parseWrite = function () {
    var kw = this.next(); // write / writeln
    var newline = kw.isKw('writeln');
    var args = [];
    if (this.matchSym('(')) {
      if (!this.peek().isSym(')')) {
        while (true) {
          var arg = { value: this.parseExpression(), width: null, decimals: null };
          if (this.matchSym(':')) {
            arg.width = this.parseExpression();
            if (this.matchSym(':')) arg.decimals = this.parseExpression();
          }
          args.push(arg);
          if (!this.matchSym(',')) break;
        }
      }
      this.expectSym(')', 'يبدو أن القوس ) ناقص في نهاية ' + kw.original + '.');
    } else if (!newline) {
      throw err("بعد Write نكتب ما نريد طباعته بين قوسين، مثل: Write('Hello');", this.peek().line);
    }
    return function (it) {
      it.tick(kw.line);
      args.forEach(function (arg) {
        var v = arg.value(it);
        var txt;
        if (arg.decimals !== null) {
          var dec = arg.decimals(it).toLong();
          if (dec < 0) dec = 0;
          if (dec > 20) dec = 20;
          txt = fmtFixed(v.toDouble(), dec);
        } else {
          txt = v.format();
        }
        if (arg.width !== null) {
          var w = arg.width(it).toLong();
          while (txt.length < w) txt = ' ' + txt;
        }
        it.appendOutput(txt, kw.line);
      });
      if (newline) it.appendOutput('\n', kw.line);
    };
  };

  Parser.prototype.parseRead = function () {
    var kw = this.next(); // read / readln
    var newline = kw.isKw('readln');
    var targets = [];
    if (this.matchSym('(')) {
      if (!this.peek().isSym(')')) {
        while (true) {
          targets.push(this.parseTarget());
          if (!this.matchSym(',')) break;
        }
      }
      this.expectSym(')', 'يبدو أن القوس ) ناقص في نهاية ' + kw.original + '.');
    } else if (!newline) {
      throw err('بعد Read نكتب اسم المتغير بين قوسين، مثل: Read(X);', this.peek().line);
    }
    return function (it) {
      it.tick(kw.line);
      targets.forEach(function (target) { it.readInput(target); });
      if (newline) it.skipRestOfLine();
    };
  };

  // ---------- التعبيرات ----------

  Parser.prototype.parseExpression = function () {
    return this.parseOr();
  };

  // تساهل تعليمي: and/or أضعف من المقارنات حتى يعمل X > 0 And Y > 0 بدون أقواس
  Parser.prototype.parseOr = function () {
    var left = this.parseAnd();
    while (this.peek().isKw('or') || this.peek().isKw('xor')) {
      var op = this.next();
      var right = this.parseAnd();
      left = (function (l, op, right) {
        return function (it) {
          var a = l(it).truthy();
          if (op.isKw('or') && a) return Value.ofBool(true);
          var b = right(it).truthy();
          return Value.ofBool(op.isKw('xor') ? a !== b : a || b);
        };
      })(left, op, right);
    }
    return left;
  };

  Parser.prototype.parseAnd = function () {
    var left = this.parseRelational();
    while (this.peek().isKw('and')) {
      this.next();
      var right = this.parseRelational();
      left = (function (l, right) {
        return function (it) {
          if (!l(it).truthy()) return Value.ofBool(false);
          return Value.ofBool(right(it).truthy());
        };
      })(left, right);
    }
    return left;
  };

  Parser.prototype.parseRelational = function () {
    var left = this.parseAdditive();
    while (true) {
      var t = this.peek();
      if (t.type === Tok.SYMBOL && (t.text === '=' || t.text === '<>'
          || t.text === '<' || t.text === '>' || t.text === '<='
          || t.text === '>=')) {
        this.next();
        var right = this.parseAdditive();
        left = (function (l, t, right) {
          return function (it) {
            var cmp = compareValues(l(it), right(it), t.line);
            switch (t.text) {
              case '=': return Value.ofBool(cmp === 0);
              case '<>': return Value.ofBool(cmp !== 0);
              case '<': return Value.ofBool(cmp < 0);
              case '>': return Value.ofBool(cmp > 0);
              case '<=': return Value.ofBool(cmp <= 0);
              default: return Value.ofBool(cmp >= 0);
            }
          };
        })(left, t, right);
      } else if (t.isKw('in')) {
        throw unsupported('المجموعات وعملية In', t.line);
      } else {
        break;
      }
    }
    return left;
  };

  Parser.prototype.parseAdditive = function () {
    var left = this.parseMultiplicative();
    while (this.peek().isSym('+') || this.peek().isSym('-')) {
      var op = this.next();
      var right = this.parseMultiplicative();
      left = (function (l, op, right) {
        return function (it) { return arith(l(it), right(it), op.text, op.line); };
      })(left, op, right);
    }
    return left;
  };

  Parser.prototype.parseMultiplicative = function () {
    var left = this.parseUnary();
    while (true) {
      var t = this.peek();
      var op = null;
      if (t.isSym('*') || t.isSym('/')) op = t.text;
      else if (t.isKw('div') || t.isKw('mod')) op = t.text;
      else if (t.isKw('shl') || t.isKw('shr')) op = t.text;
      if (op === null) break;
      this.next();
      var right = this.parseUnary();
      left = (function (l, op, line, right) {
        return function (it) { return arith(l(it), right(it), op, line); };
      })(left, op, t.line, right);
    }
    return left;
  };

  Parser.prototype.parseUnary = function () {
    var t = this.peek();
    if (t.isKw('not')) {
      this.next();
      var operand = this.parseUnary();
      return function (it) { return Value.ofBool(!operand(it).truthy()); };
    }
    if (t.isSym('-') || t.isSym('+')) {
      this.next();
      var operand2 = this.parseUnary();
      return function (it) {
        var v = operand2(it);
        if (!v.isNumeric()) {
          throw err('لا يمكن تطبيق «' + t.text + '» على نص.', t.line);
        }
        if (t.isSym('+')) return v;
        return v.isReal() ? Value.ofReal(-v.toDouble()) : Value.ofInt(-v.toLong());
      };
    }
    return this.parseFactor();
  };

  Parser.prototype.parseFactor = function () {
    var t = this.peek();
    if (t.type === Tok.INT_LIT) {
      this.next();
      if (BigInt(t.text) > 9223372036854775807n) {
        throw err('العدد «' + t.text + '» كبير جدًا.', t.line);
      }
      var v = Number(t.text);
      return function () { return Value.ofInt(v); };
    }
    if (t.type === Tok.REAL_LIT) {
      this.next();
      var v2 = Number(t.text);
      return function () { return Value.ofReal(v2); };
    }
    if (t.type === Tok.STRING_LIT) {
      this.next();
      // حرف واحد = Char، وأكثر = String (كما في باسكال)
      if (t.text.length === 1) {
        var code = t.text.charCodeAt(0);
        return function () { return Value.ofChar(code); };
      }
      var s = t.text;
      return function () { return Value.ofString(s); };
    }
    if (this.matchSym('(')) {
      var inner = this.parseExpression();
      this.expectSym(')', 'يبدو أن القوس ) ناقص.');
      return inner;
    }
    if (t.isSym('^')) {
      throw unsupported('المؤشرات (^) والقوائم المتصلة', t.line);
    }
    if (t.type === Tok.IDENT && !this.isKeyword(t.text)) {
      this.next();
      if (t.isKw('true')) return function () { return Value.ofBool(true); };
      if (t.isKw('false')) return function () { return Value.ofBool(false); };
      if (t.isKw('pi')) return function () { return Value.ofReal(Math.PI); };
      // عنصر مصفوفة A[i]
      if (this.matchSym('[')) {
        var index = this.parseExpression();
        if (this.peek().isSym(',')) {
          throw unsupported('المصفوفات متعددة الأبعاد', this.peek().line);
        }
        this.expectSym(']', 'يبدو أن القوس ] ناقص بعد فهرس المصفوفة.');
        var target = { name: t.text, display: t.original, index: index, line: t.line };
        return function (it) { return it.readTarget(target); };
      }
      // دالة جاهزة مثل Sqrt(X)
      if (this.peek().isSym('(') && isBuiltin(t.text)) {
        this.next();
        var args = [];
        if (!this.peek().isSym(')')) {
          args.push(this.parseExpression());
          while (this.matchSym(',')) args.push(this.parseExpression());
        }
        this.expectSym(')', 'يبدو أن القوس ) ناقص بعد ' + t.original + '.');
        return function (it) { return callBuiltin(t, args, it); };
      }
      if (this.peek().isSym('(')) {
        throw err('لا أعرف دالة باسم «' + t.original + '». '
          + 'الدوال المعرفة من المستخدم غير مدعومة في هذا المفسر المبسط.', t.line);
      }
      if (this.peek().isSym('^')) {
        throw unsupported('المؤشرات (^) والقوائم المتصلة', this.peek().line);
      }
      var target2 = { name: t.text, display: t.original, index: null, line: t.line };
      return function (it) { return it.readTarget(target2); };
    }
    this.checkUnsupported(t);
    throw err('كنت أتوقع قيمة أو متغيرًا هنا، لكن وجدت ' + t.describe() + '.', t.line);
  };

  var BUILTINS = {};
  ('sqr sqrt abs trunc round int frac length ord chr succ pred odd upcase sin '
    + 'cos exp ln copy pos concat random').split(' ')
    .forEach(function (w) { BUILTINS[w] = true; });

  function isBuiltin(name) { return BUILTINS[name] === true; }

  function callBuiltin(name, args, it) {
    var vals = args.map(function (a) { return a(it); });
    var v = vals.length === 0 ? Value.ofInt(0) : vals[0];
    switch (name.text) {
      case 'sqr':
        return v.isReal() ? Value.ofReal(v.toDouble() * v.toDouble())
          : Value.ofInt(v.toLong() * v.toLong());
      case 'sqrt':
        if (v.toDouble() < 0) {
          throw err('لا يمكن حساب الجذر التربيعي لعدد سالب.', name.line);
        }
        return Value.ofReal(Math.sqrt(v.toDouble()));
      case 'abs':
        return v.isReal() ? Value.ofReal(Math.abs(v.toDouble()))
          : Value.ofInt(Math.abs(v.toLong()));
      case 'trunc': return Value.ofInt(javaLong(v.toDouble()));
      case 'round': return Value.ofInt(Math.round(v.toDouble()));
      case 'int': return Value.ofReal(javaLong(v.toDouble()));
      case 'frac': return Value.ofReal(v.toDouble() - javaLong(v.toDouble()));
      case 'length': return Value.ofInt(v.text().length);
      case 'ord': return Value.ofInt(v.kind === Kind.BOOL ? v.i : v.toLong());
      case 'chr': return Value.ofChar(v.toLong());
      case 'succ':
        return v.kind === Kind.CHAR ? Value.ofChar(v.i + 1)
          : Value.ofInt(v.toLong() + 1);
      case 'pred':
        return v.kind === Kind.CHAR ? Value.ofChar(v.i - 1)
          : Value.ofInt(v.toLong() - 1);
      case 'odd': return Value.ofBool(v.toLong() % 2 !== 0);
      case 'upcase':
        return Value.ofChar(String.fromCharCode(v.toLong()).toUpperCase().charCodeAt(0));
      case 'sin': return Value.ofReal(Math.sin(v.toDouble()));
      case 'cos': return Value.ofReal(Math.cos(v.toDouble()));
      case 'exp': return Value.ofReal(Math.exp(v.toDouble()));
      case 'ln':
        if (v.toDouble() <= 0) {
          throw err('لا يمكن حساب اللوغاريتم لعدد صفر أو سالب.', name.line);
        }
        return Value.ofReal(Math.log(v.toDouble()));
      case 'copy': {
        var s = v.text();
        var from = vals.length > 1 ? vals[1].toLong() : 1;
        var count = vals.length > 2 ? vals[2].toLong() : s.length;
        var start = Math.max(0, Math.min(from - 1, s.length));
        var end = Math.max(start, Math.min(start + count, s.length));
        return Value.ofString(s.substring(start, end));
      }
      case 'pos': {
        var sub = v.text();
        var s2 = vals.length > 1 ? vals[1].text() : '';
        return Value.ofInt(s2.indexOf(sub) + 1);
      }
      case 'concat': {
        var sb = '';
        vals.forEach(function (x) { sb += x.text(); });
        return Value.ofString(sb);
      }
      case 'random': {
        var bound = vals.length === 0 ? 0 : v.toLong();
        if (bound <= 0) return Value.ofReal(Math.random());
        return Value.ofInt(Math.trunc(Math.random() * bound));
      }
      default:
        throw err('لا أعرف دالة باسم «' + name.original + '».', name.line);
    }
  }

  // ================================================================
  // العمليات على القيم
  // ================================================================

  function valuesEqual(a, b) {
    try {
      return compareValues(a, b, 0) === 0;
    } catch (e) {
      if (e instanceof InterpError) return false;
      throw e;
    }
  }

  function compareValues(a, b, line) {
    if (a.isNumeric() && b.isNumeric()) {
      return doubleCompare(a.toDouble(), b.toDouble());
    }
    if (a.isText() && b.isText()) {
      var ta = a.text(), tb = b.text();
      return ta < tb ? -1 : (ta > tb ? 1 : 0);
    }
    if (a.kind === Kind.BOOL && b.kind === Kind.BOOL) {
      return a.i < b.i ? -1 : (a.i > b.i ? 1 : 0);
    }
    if (a.kind === Kind.BOOL || b.kind === Kind.BOOL) {
      var x = a.truthy() ? 1 : 0, y = b.truthy() ? 1 : 0;
      return x < y ? -1 : (x > y ? 1 : 0);
    }
    throw err('لا يمكن مقارنة ' + kindName(a.kind) + ' مع ' + kindName(b.kind) + '.', line);
  }

  // Double.compare في Java: NaN أكبر من كل شيء، و-0.0 أصغر من 0.0
  function doubleCompare(a, b) {
    if (a < b) return -1;
    if (a > b) return 1;
    if (a === b) {
      if (a === 0) {
        var aNeg = 1 / a === -Infinity, bNeg = 1 / b === -Infinity;
        if (aNeg && !bNeg) return -1;
        if (!aNeg && bNeg) return 1;
      }
      return 0;
    }
    return isNaN(a) ? 1 : -1; // أحدهما NaN
  }

  function kindName(k) {
    switch (k) {
      case Kind.INT: return 'عدد صحيح';
      case Kind.REAL: return 'عدد حقيقي';
      case Kind.CHAR: return 'حرف';
      case Kind.STRING: return 'نص';
      case Kind.BOOL: return 'قيمة منطقية';
      default: return 'قيمة';
    }
  }

  function arith(a, b, op, line) {
    // دمج النصوص بـ +
    if (op === '+' && (a.isText() || b.isText())) {
      return Value.ofString(a.text() + b.text());
    }
    if (!a.isNumeric() || !b.isNumeric()) {
      throw err('العملية «' + op + '» تُجرى على أعداد فقط، لا على نصوص.', line);
    }
    switch (op) {
      case '+':
        return (a.isReal() || b.isReal())
          ? Value.ofReal(a.toDouble() + b.toDouble())
          : Value.ofInt(a.toLong() + b.toLong());
      case '-':
        return (a.isReal() || b.isReal())
          ? Value.ofReal(a.toDouble() - b.toDouble())
          : Value.ofInt(a.toLong() - b.toLong());
      case '*':
        return (a.isReal() || b.isReal())
          ? Value.ofReal(a.toDouble() * b.toDouble())
          : Value.ofInt(a.toLong() * b.toLong());
      case '/':
        if (b.toDouble() === 0) {
          throw err('قسمة على صفر! لا يمكن القسمة على صفر، راجع قيمة المقسوم عليه.', line);
        }
        return Value.ofReal(a.toDouble() / b.toDouble());
      case 'div':
        if (b.toLong() === 0) {
          throw err('قسمة على صفر في div! لا يمكن القسمة على صفر.', line);
        }
        // BigInt: قسمة صحيحة بقطع نحو الصفر كما في Java
        return Value.ofInt(Number(BigInt(a.toLong()) / BigInt(b.toLong())));
      case 'mod':
        if (b.toLong() === 0) {
          throw err('باقي قسمة على صفر في mod! لا يمكن القسمة على صفر.', line);
        }
        return Value.ofInt(Number(BigInt(a.toLong()) % BigInt(b.toLong())));
      case 'shl':
        return Value.ofInt(Number(BigInt.asIntN(64,
          BigInt(a.toLong()) << (BigInt(b.toLong()) & 63n))));
      case 'shr':
        return Value.ofInt(Number(BigInt.asIntN(64,
          BigInt(a.toLong()) >> (BigInt(b.toLong()) & 63n))));
      default:
        throw err('عملية غير معروفة: «' + op + '».', line);
    }
  }

  // ================================================================
  // المنفذ (Interpreter)
  // ================================================================

  function Interpreter(inputs) {
    this.output = '';
    this.vars = Object.create(null);
    this.inputTokens = [];
    this.inputLines = [];
    this.inputPos = 0;
    this.lastInputLine = -1;
    this.steps = 0;
    if (inputs != null) {
      var lines = String(inputs).split('\n');
      for (var ln = 0; ln < lines.length; ln++) {
        var trimmed = javaTrim(lines[ln]);
        if (trimmed === '') continue;
        var toks = trimmed.split(/[ \t\n\x0B\f\r]+/);
        for (var k = 0; k < toks.length; k++) {
          this.inputTokens.push(toks[k]);
          this.inputLines.push(ln);
        }
      }
    }
  }

  Interpreter.prototype.execute = function (program) {
    try {
      var self = this;
      program.declarations.forEach(function (d) { d(self); });
      program.mainBody(this);
    } catch (e) {
      if (e instanceof HaltSignal) return; // Halt: إنهاء طبيعي للبرنامج
      throw e;
    }
  };

  Interpreter.prototype.tick = function (line) {
    if (++this.steps > MAX_STEPS) {
      throw err('تجاوز البرنامج حد الخطوات (' + MAX_STEPS
        + ' خطوة) وتوقف. يبدو أن فيه حلقة لا تنتهي — راجع شرط الحلقة '
        + 'وتأكد أن متغيرها يتغير داخلها.', line);
    }
  };

  Interpreter.prototype.appendOutput = function (txt, line) {
    if (this.output.length + txt.length > MAX_OUTPUT) {
      throw err('الناتج كبير جدًا وتوقف البرنامج. يبدو أن فيه حلقة تطبع بلا نهاية.', line);
    }
    this.output += txt;
  };

  Interpreter.prototype.declare = function (name, variable, line) {
    if (Object.prototype.hasOwnProperty.call(this.vars, name)) {
      throw err('المتغير «' + variable.displayName + '» معرف من قبل. '
        + 'عرّف كل متغير مرة واحدة فقط.', line);
    }
    this.vars[name] = variable;
  };

  Interpreter.prototype.lookup = function (target) {
    var variable = this.vars[target.name];
    if (variable === undefined) {
      throw err('المتغير «' + target.display + '» غير معرف. '
        + 'عرّفه أولًا في قسم Var قبل Begin.', target.line);
    }
    return variable;
  };

  Interpreter.prototype.readTarget = function (target) {
    var variable = this.lookup(target);
    if (target.index !== null) {
      if (!variable.isArray) {
        throw err('«' + variable.displayName + '» ليس مصفوفة، فلا يُستخدم معه فهرس [ ].', target.line);
      }
      return variable.get(target.index(this).toLong(), target.line);
    }
    if (variable.isArray) {
      throw err('المصفوفة «' + variable.displayName
        + '» تحتاج فهرسًا بين [ ]، مثل: ' + variable.displayName + '[1].', target.line);
    }
    return variable.value;
  };

  Interpreter.prototype.assign = function (target, value) {
    var variable = this.lookup(target);
    if (variable.isConst) {
      throw err('«' + variable.displayName + '» ثابت (Const) لا يمكن تغيير قيمته.', target.line);
    }
    if (target.index !== null) {
      if (!variable.isArray) {
        throw err('«' + variable.displayName + '» ليس مصفوفة، فلا يُستخدم معه فهرس [ ].', target.line);
      }
      variable.set(target.index(this).toLong(), value, target.line);
      return;
    }
    if (variable.isArray) {
      throw err('لا يمكن إسناد قيمة للمصفوفة «' + variable.displayName
        + '» كلها؛ أسند لعنصر منها مثل: ' + variable.displayName + '[1] := ...', target.line);
    }
    variable.value = value.convertTo(variable.type, target.line);
  };

  Interpreter.prototype.readInput = function (target) {
    var variable = this.lookup(target);
    if (this.inputPos >= this.inputTokens.length) {
      throw err('البرنامج يحتاج قيمة إدخال للمتغير «' + variable.displayName
        + '» لكن لا توجد قيم متبقية. اكتب قيم الإدخال في حقل المدخلات '
        + 'أسفل الكود (مفصولة بمسافات) ثم شغّل مرة أخرى.', target.line);
    }
    var tok = this.inputTokens[this.inputPos];
    this.lastInputLine = this.inputLines[this.inputPos];
    this.inputPos++;
    var parsed;
    switch (variable.type) {
      case Kind.INT: {
        var d = parseJavaDouble(tok);
        if (d === null) throw this.badInput(tok, variable, target);
        parsed = Value.ofInt(javaLong(d));
        break;
      }
      case Kind.REAL: {
        var d2 = parseJavaDouble(tok);
        if (d2 === null) throw this.badInput(tok, variable, target);
        parsed = Value.ofReal(d2);
        break;
      }
      case Kind.CHAR:
        parsed = Value.ofChar(tok.length === 0 ? 0 : tok.charCodeAt(0));
        break;
      case Kind.BOOL:
        parsed = Value.ofBool(tok.toLowerCase() === 'true' || tok === '1');
        break;
      default:
        parsed = Value.ofString(tok);
        break;
    }
    this.assign(target, parsed);
  };

  Interpreter.prototype.badInput = function (tok, variable, target) {
    return err('قيمة الإدخال «' + tok + '» ليست عددًا صالحًا للمتغير «'
      + variable.displayName + '». راجع حقل المدخلات.', target.line);
  };

  // ReadLn: تجاهل بقية قيم سطر الإدخال الحالي
  Interpreter.prototype.skipRestOfLine = function () {
    while (this.inputPos < this.inputTokens.length
        && this.inputLines[this.inputPos] === this.lastInputLine) {
      this.inputPos++;
    }
  };

  // ================================================================
  // نقطة الدخول
  // ================================================================

  function run(code, inputs) {
    if (code == null || javaTrim(String(code)) === '') {
      return { output: '', error: 'لا يوجد كود لتشغيله. اكتب البرنامج أولًا ثم اضغط تشغيل.' };
    }
    var interp = new Interpreter(inputs);
    try {
      var tokens = new Lexer(String(code)).tokenize();
      var program = new Parser(tokens).parseProgram();
      interp.execute(program);
      return { output: interp.output, error: null };
    } catch (e) {
      if (e instanceof InterpError) {
        return { output: interp.output, error: e.format() };
      }
      if (e instanceof RangeError) { // StackOverflowError في Java
        return {
          output: interp.output,
          error: 'البرنامج معقد جدًا أو فيه تكرار لا ينتهي. بسّط الكود وحاول مرة أخرى.'
        };
      }
      // لا نعرض استثناءات خامًا للطالب أبدًا
      return {
        output: interp.output,
        error: 'حدث خطأ غير متوقع أثناء تشغيل البرنامج. راجع الكود وحاول مرة أخرى.'
      };
    }
  }

  // ================================================================
  // الأمثلة وأزرار الأوامر (من PascalEditorActivity.java)
  // ================================================================

  var DEFAULT_CODE =
    'Program First;\n'
    + 'Begin\n'
    + "    WriteLn('Hello World');\n"
    + 'End.\n';

  // label, snippet (| = موضع المؤشر بعد الإدراج)
  var COMMANDS = [
    ['هيكل البرنامج', 'Program MyProgram;\nVar\n    |\nBegin\n    \nEnd.\n'],
    ['Program', 'Program |;'],
    ['Var', 'Var\n    |: Integer;'],
    ['Const', 'Const | = ;'],
    ['Begin..End', 'Begin\n    |\nEnd'],
    ['Write', 'Write(|);'],
    ['WriteLn', 'WriteLn(|);'],
    ['Read', 'Read(|);'],
    ['ReadLn', 'ReadLn(|);'],
    ['Integer', 'Integer'],
    ['Real', 'Real'],
    ['Char', 'Char'],
    ['String', 'String'],
    ['Boolean', 'Boolean'],
    ['Array', 'Array[1..|] Of Integer'],
    ['If', 'If | Then\n    '],
    ['Else', 'Else\n    |'],
    ['Case', 'Case | Of\n    1: ;\n    2: ;\nElse\n    ;\nEnd'],
    ['For', 'For I := 1 To | Do\n    '],
    ['While', 'While | Do\n    '],
    ['Repeat', 'Repeat\n    |\nUntil ;'],
    ['div', ' div '],
    ['mod', ' mod '],
    ['and', ' And '],
    ['or', ' Or '],
    ['not', 'Not '],
    [':=', ' := '],
    ['تعليق', '{ | }'],
    ["'نص'", "'|'"],
    [';', ';'],
    ['( )', '(|)'],
    ['[ ]', '[|]']
  ];

  var EXAMPLES = [
    {
      title: 'أول برنامج',
      input: '',
      code:
        'Program First;\n'
        + 'Begin\n'
        + "    WriteLn('Hello World');\n"
        + "    WriteLn('The First Program');\n"
        + 'End.\n'
    },
    {
      title: 'مجموع ومتوسط أعداد',
      input: '4\n10 20 30 40',
      code:
        '{ مجموع ومتوسط أعداد: اكتب في حقل المدخلات عدد الأعداد ثم الأعداد }\n'
        + 'Program SumAverage;\n'
        + 'Var\n'
        + '    N, I, X, Sum: Integer;\n'
        + '    Average: Real;\n'
        + 'Begin\n'
        + "    WriteLn('Enter count then numbers');\n"
        + '    ReadLn(N);\n'
        + '    Sum := 0;\n'
        + '    For I := 1 To N Do\n'
        + '    Begin\n'
        + '        Read(X);\n'
        + '        Sum := Sum + X;\n'
        + '    End;\n'
        + '    Average := Sum / N;\n'
        + "    WriteLn('Sum = ', Sum);\n"
        + "    WriteLn('Average = ', Average);\n"
        + 'End.\n'
    },
    {
      title: 'بحث ثنائي (الباب الثالث)',
      input: '',
      code:
        '{ البحث الثنائي في مصفوفة مرتبة: نبحث عن 350 }\n'
        + 'Program BinarySearch;\n'
        + 'Var\n'
        + '    A: Array[1..8] Of Integer;\n'
        + '    First, Last, Mid, Key, Pos: Integer;\n'
        + '    Found: Boolean;\n'
        + 'Begin\n'
        + '    A[1] := 110; A[2] := 112; A[3] := 156; A[4] := 210;\n'
        + '    A[5] := 257; A[6] := 296; A[7] := 350; A[8] := 892;\n'
        + '    Key := 350;\n'
        + '    First := 1;\n'
        + '    Last := 8;\n'
        + '    Found := False;\n'
        + '    Pos := 0;\n'
        + '    While (First <= Last) And (Not Found) Do\n'
        + '    Begin\n'
        + '        Mid := (First + Last) div 2;\n'
        + '        If A[Mid] = Key Then\n'
        + '        Begin\n'
        + '            Found := True;\n'
        + '            Pos := Mid;\n'
        + '        End\n'
        + '        Else If A[Mid] < Key Then\n'
        + '            First := Mid + 1\n'
        + '        Else\n'
        + '            Last := Mid - 1;\n'
        + '    End;\n'
        + '    If Found Then\n'
        + "        WriteLn(Key, ' found at position ', Pos)\n"
        + '    Else\n'
        + "        WriteLn(Key, ' not found');\n"
        + 'End.\n'
    },
    {
      title: 'ترتيب فقاعة (الباب الثالث)',
      input: '',
      code:
        '{ ترتيب الفقاعة: مقارنة كل عنصرين متجاورين والتبديل عند الحاجة }\n'
        + 'Program BubbleSort;\n'
        + 'Var\n'
        + '    A: Array[1..5] Of Integer;\n'
        + '    I, J, Temp: Integer;\n'
        + 'Begin\n'
        + '    A[1] := 50; A[2] := 20; A[3] := 40; A[4] := 10; A[5] := 30;\n'
        + '    For I := 1 To 4 Do\n'
        + '        For J := 1 To 5 - I Do\n'
        + '            If A[J] > A[J + 1] Then\n'
        + '            Begin\n'
        + '                Temp := A[J];\n'
        + '                A[J] := A[J + 1];\n'
        + '                A[J + 1] := Temp;\n'
        + '            End;\n'
        + "    Write('Sorted: ');\n"
        + '    For I := 1 To 5 Do\n'
        + "        Write(A[I], ' ');\n"
        + '    WriteLn;\n'
        + 'End.\n'
    },
    {
      title: 'مكدس بمصفوفة وTop (الباب الثاني)',
      input: '',
      code:
        '{ مكدس بمصفوفة وTop: Push للإضافة وPop للحذف من القمة }\n'
        + 'Program StackExample;\n'
        + 'Var\n'
        + '    Stack: Array[1..5] Of Integer;\n'
        + '    Top, X: Integer;\n'
        + 'Begin\n'
        + '    Top := 0;              { المكدس فارغ }\n'
        + '    { Push 10 }\n'
        + '    Top := Top + 1; Stack[Top] := 10;\n'
        + '    { Push 20 }\n'
        + '    Top := Top + 1; Stack[Top] := 20;\n'
        + '    { Push 30 }\n'
        + '    Top := Top + 1; Stack[Top] := 30;\n'
        + "    WriteLn('Top = ', Stack[Top]);\n"
        + '    { Pop }\n'
        + '    X := Stack[Top];\n'
        + '    Top := Top - 1;\n'
        + "    WriteLn('Popped = ', X);\n"
        + "    WriteLn('New Top = ', Stack[Top]);\n"
        + "    WriteLn('Size = ', Top);\n"
        + 'End.\n'
    }
  ];

  root.PascalInterp = { run: run };
  root.PascalExamples = EXAMPLES;
  root.PascalCommands = COMMANDS.map(function (c) { return {label:c[0], snippet:c[1]}; });
  root.PascalCommandSnippets = COMMANDS.map(function (c) {
    return { label: c[0], snippet: c[1] };
  });
  root.PascalDefaultCode = DEFAULT_CODE;

  // للاختبار بـNode فقط؛ في المتصفح لا أثر له
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      PascalInterp: root.PascalInterp,
      PascalExamples: root.PascalExamples,
      PascalCommands: root.PascalCommands,
      PascalCommandSnippets: root.PascalCommandSnippets,
      PascalDefaultCode: root.PascalDefaultCode
    };
  }
})(typeof window !== 'undefined' ? window : globalThis);
