/*
 * مفسّر C++ تعليمي للمتصفح — منقول أمينًا من CppInterpreter.java
 * (تطبيق «منصة علوم الحاسوب»، الوحدة الخامسة للصف الأول الثانوي)،
 * والأمثلة وأزرار الأوامر من CppEditorActivity.java.
 *
 * الواجهة:
 *   window.CppInterp.run(code, input) -> { output, error }
 *     output: كل ما طبعه البرنامج (قد يكون فارغًا، ويشمل ما طُبع قبل الخطأ)
 *     error : null عند النجاح، وإلا رسالة عربية بسيطة مع رقم السطر إن أمكن
 *   window.CppExamples  = [{ title, code }]          أمثلة التطبيق الخمسة
 *   window.CppCommands  = [{ label, snippet }]       أزرار الأوامر؛ العلامة |
 *                                                    في snippet هي موضع المؤشر
 *                                                    بعد الإدراج (كما في التطبيق)
 *   window.CppDefaultCode                            كود البداية في المحرر
 *
 * سلوك مطابق للأصل:
 * - العدد العشري ذو القيمة الصحيحة (32.0) يُطبع بدون كسور: 32.
 * - غير ذلك بحد أقصى 10 منازل عشرية مع حذف الأصفار الزائدة (98.6).
 * - bool يُطبع 1 أو 0. حد خطوات التنفيذ 200000، وحد الناتج 100000 حرف.
 * - المصفوفات والمؤشرات والدوال المعرفة من المستخدم والكلاسات غير مدعومة،
 *   وتُرفض بنفس رسالة الأصل العربية.
 */
(function () {
  'use strict';

  var MAX_STEPS = 200000;
  var MAX_OUTPUT = 100000;

  // ================================================================
  // الأمثلة وأزرار الأوامر (من CppEditorActivity.java حرفيًا)
  // ================================================================

  var DEFAULT_CODE =
    '#include <iostream>\n' +
    'using namespace std;\n\n' +
    'int main()\n' +
    '{\n' +
    '    cout << "Hello World" << endl;\n' +
    '    return 0;\n' +
    '}\n';

  var EXAMPLES = [
    {
      title: 'أول برنامج',
      code: '#include <iostream>\nusing namespace std;\n\nint main()\n{\n' +
        '    cout << "Hello World" << endl;\n' +
        '    cout << "The First Program";\n' +
        '    return 0;\n}\n'
    },
    {
      title: 'متغيرات وإدخال (مجموع عددين)',
      code: '#include <iostream>\nusing namespace std;\n\nint main()\n{\n' +
        '    int x, y, sum;\n' +
        '    cout << "Enter two numbers" << endl;\n' +
        '    cin >> x >> y;\n' +
        '    sum = x + y;\n' +
        '    cout << "sum is = " << sum << endl;\n' +
        '    return 0;\n}\n'
    },
    {
      title: 'شرط: ناجح أم راسب',
      code: '#include <iostream>\nusing namespace std;\n\nint main()\n{\n' +
        '    double degree;\n' +
        '    cout << "Enter your degree: ";\n' +
        '    cin >> degree;\n' +
        '    if (degree >= 50)\n' +
        '        cout << "Pass" << endl;\n' +
        '    else\n' +
        '        cout << "Fail" << endl;\n' +
        '    return 0;\n}\n'
    },
    {
      title: 'حلقة: مجموع 1 إلى 100',
      code: '#include <iostream>\nusing namespace std;\n\nint main()\n{\n' +
        '    int sum = 0;\n' +
        '    for (int i = 1; i <= 100; i++)\n' +
        '        sum = sum + i;\n' +
        '    cout << "sum = " << sum << endl;\n' +
        '    return 0;\n}\n'
    },
    {
      title: 'تحويل درجة الحرارة',
      code: '#include <iostream>\nusing namespace std;\n\nint main()\n{\n' +
        '    double c = 37;\n' +
        '    double f = c * 9.0 / 5.0 + 32;\n' +
        '    cout << "Fahrenheit = " << f << endl;\n' +
        '    return 0;\n}\n'
    }
  ];

  // label = نص الزر، snippet = ما يُدرج عند المؤشر (| = موضع المؤشر بعد الإدراج)
  var COMMANDS = [
    { label: 'هيكل البرنامج', snippet: '#include <iostream>\nusing namespace std;\n\nint main()\n{\n    |\n    return 0;\n}\n' },
    { label: 'cout', snippet: 'cout << | << endl;' },
    { label: 'cin', snippet: 'cin >> |;' },
    { label: 'endl', snippet: 'endl' },
    { label: 'int', snippet: 'int |;' },
    { label: 'double', snippet: 'double |;' },
    { label: 'float', snippet: 'float |;' },
    { label: 'char', snippet: 'char |;' },
    { label: 'string', snippet: 'string |;' },
    { label: 'bool', snippet: 'bool |;' },
    { label: 'const', snippet: 'const int | = ;' },
    { label: 'if', snippet: 'if (|)\n{\n    \n}' },
    { label: 'else', snippet: 'else\n{\n    |\n}' },
    { label: 'else if', snippet: 'else if (|)\n{\n    \n}' },
    { label: 'switch', snippet: 'switch (|)\n{\n    case 1:\n        break;\n    default:\n        break;\n}' },
    { label: 'for', snippet: 'for (int i = 1; i <= |; i++)\n{\n    \n}' },
    { label: 'while', snippet: 'while (|)\n{\n    \n}' },
    { label: 'do while', snippet: 'do\n{\n    |\n} while ();' },
    { label: 'break', snippet: 'break;' },
    { label: 'return', snippet: 'return 0;' },
    { label: '+ - * / %', snippet: ' | ' },
    { label: '++', snippet: '++' },
    { label: '--', snippet: '--' },
    { label: '==', snippet: ' == ' },
    { label: '!=', snippet: ' != ' },
    { label: '&&', snippet: ' && ' },
    { label: '||', snippet: ' || ' },
    { label: 'تعليق', snippet: '// |' },
    { label: '"نص"', snippet: '"|"' },
    { label: "'حرف'", snippet: "'|'" },
    { label: ';', snippet: ';' },
    { label: '{ }', snippet: '{\n    |\n}' }
  ];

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
    return new InterpError(what + ' غير مدعومة في هذا المفسر التعليمي المبسط بعد. ' +
      'جرّب كتابة البرنامج بدونها.', line);
  }

  // ================================================================
  // الأنواع والقيم
  // ================================================================

  // kind: 'INT' | 'DOUBLE' | 'CHAR' | 'STRING' | 'BOOL' | 'ENDL'
  // i: INT وCHAR (رمز الحرف) وBOOL (0/1) — d: DOUBLE — s: STRING
  function Value(kind, i, d, s) {
    this.kind = kind;
    this.i = i;
    this.d = d;
    this.s = s;
  }
  function ofInt(v) { return new Value('INT', v, v, null); }
  function ofDouble(v) { return new Value('DOUBLE', Math.trunc(v), v, null); }
  function ofChar(code) { return new Value('CHAR', code, code, null); }
  function ofString(v) { return new Value('STRING', 0, 0, v == null ? '' : v); }
  function ofBool(v) { return new Value('BOOL', v ? 1 : 0, v ? 1 : 0, null); }
  function endlValue() { return new Value('ENDL', 0, 0, null); }

  function defaultOf(k) {
    switch (k) {
      case 'DOUBLE': return ofDouble(0);
      case 'CHAR': return ofChar(0);
      case 'STRING': return ofString('');
      case 'BOOL': return ofBool(false);
      default: return ofInt(0);
    }
  }

  Value.prototype.isNumeric = function () {
    return this.kind !== 'STRING' && this.kind !== 'ENDL';
  };
  Value.prototype.isDouble = function () { return this.kind === 'DOUBLE'; };
  Value.prototype.toDouble = function () {
    return this.kind === 'DOUBLE' ? this.d : this.i;
  };
  Value.prototype.toLong = function () {
    return this.kind === 'DOUBLE' ? Math.trunc(this.d) : this.i;
  };
  Value.prototype.truthy = function () {
    return this.kind === 'DOUBLE' ? this.d !== 0 : this.i !== 0;
  };

  Value.prototype.toLongChecked = function (line) {
    if (this.kind === 'STRING') throw err('لا يمكن إسناد نص إلى متغير عددي.', line);
    if (this.kind === 'ENDL') throw err('لا يمكن إسناد endl إلى متغير.', line);
    return this.toLong();
  };

  // تحويل القيمة إلى نوع المتغير عند الإسناد/التصريح
  Value.prototype.convertTo = function (target, line) {
    switch (target) {
      case 'INT': return ofInt(this.toLongChecked(line));
      case 'DOUBLE':
        if (!this.isNumeric()) throw err('لا يمكن إسناد نص إلى متغير عددي.', line);
        return ofDouble(this.toDouble());
      case 'CHAR':
        if (this.kind === 'STRING') {
          return ofChar(this.s.length === 0 ? 0 : this.s.charCodeAt(0));
        }
        return ofChar(this.toLongChecked(line));
      case 'STRING':
        if (this.kind === 'ENDL') throw err('لا يمكن إسناد endl إلى متغير.', line);
        return ofString(this.format());
      case 'BOOL':
        if (this.kind === 'STRING') {
          return ofBool(this.s === 'true' || this.s === '1');
        }
        return ofBool(this.truthy());
      default: return this;
    }
  };

  // الصورة التي تُطبع بها القيمة في cout (وتُستخدم أيضًا في دمج النصوص)
  Value.prototype.format = function () {
    switch (this.kind) {
      case 'INT': return String(this.i);
      case 'BOOL': return this.i !== 0 ? '1' : '0';
      case 'CHAR': return this.i === 0 ? '' : String.fromCharCode(this.i);
      case 'STRING': return this.s;
      case 'ENDL': return '\n';
      case 'DOUBLE': return formatDouble(this.d);
      default: return '';
    }
  };

  function formatDouble(v) {
    if (Number.isNaN(v)) return 'nan';
    if (!Number.isFinite(v)) return v > 0 ? 'inf' : '-inf';
    // قيمة صحيحة: تطبع بدون كسور (32.0 -> 32)
    if (v === Math.floor(v) && Math.abs(v) < 1e15) {
      return String(Math.trunc(v));
    }
    if (v === Math.floor(v)) {
      // الأصل يمر هنا بصيغة %.10f ثم يحذف الأصفار، أي أرقام العدد كاملة
      try { return BigInt(v).toString(); } catch (e) { /* أكمل أدناه */ }
    }
    var txt = v.toFixed(10);
    var end = txt.length;
    while (end > 0 && txt.charAt(end - 1) === '0') end--;
    if (end > 0 && txt.charAt(end - 1) === '.') end--;
    return txt.substring(0, end);
  }

  function Var(type, isConst, value) {
    this.type = type;
    this.isConst = isConst;
    this.value = value;
  }

  // ================================================================
  // المحلل المعجمي (Lexer)
  // ================================================================

  // token.type: 'IDENT' | 'INT_LIT' | 'DOUBLE_LIT' | 'STRING_LIT' |
  //             'CHAR_LIT' | 'SYMBOL' | 'EOF'
  function Token(type, text, line) {
    this.type = type;
    this.text = text;
    this.line = line;
  }
  Token.prototype.isSym = function (s) {
    return this.type === 'SYMBOL' && this.text === s;
  };
  Token.prototype.isIdent = function (s) {
    return this.type === 'IDENT' && this.text === s;
  };
  Token.prototype.describe = function () {
    if (this.type === 'EOF') return 'نهاية البرنامج';
    return '«' + this.text + '»';
  };

  var RE_LETTER = /^\p{L}$/u;
  var RE_LETTER_OR_DIGIT = /^[\p{L}\p{Nd}]$/u;
  var RE_DIGIT = /^[0-9]$/;

  function isLetter(c) { return RE_LETTER.test(c); }
  function isLetterOrDigit(c) { return RE_LETTER_OR_DIGIT.test(c); }
  function isDigit(c) { return RE_DIGIT.test(c); }

  function Lexer(src) {
    this.src = src;
    this.pos = 0;
    this.line = 1;
  }

  Lexer.prototype.tokenize = function () {
    var out = [];
    var src = this.src;
    for (;;) {
      this.skipSpaceAndCommentsAndPreprocessor();
      if (this.pos >= src.length) break;
      var c = src.charAt(this.pos);
      var tokLine = this.line;
      if (isLetter(c) || c === '_') {
        var start = this.pos;
        while (this.pos < src.length) {
          var ch = src.charAt(this.pos);
          if (isLetterOrDigit(ch) || ch === '_') this.pos++;
          else break;
        }
        out.push(new Token('IDENT', src.substring(start, this.pos), tokLine));
      } else if (isDigit(c) || (c === '.' && this.pos + 1 < src.length &&
          isDigit(src.charAt(this.pos + 1)))) {
        out.push(this.readNumber(tokLine));
      } else if (c === '"') {
        out.push(new Token('STRING_LIT', this.readString(tokLine), tokLine));
      } else if (c === "'") {
        out.push(new Token('CHAR_LIT', this.readCharLiteral(tokLine), tokLine));
      } else {
        out.push(this.readSymbol(tokLine));
      }
    }
    out.push(new Token('EOF', '', this.line));
    return out;
  };

  Lexer.prototype.skipSpaceAndCommentsAndPreprocessor = function () {
    var src = this.src;
    while (this.pos < src.length) {
      var c = src.charAt(this.pos);
      if (c === '\n') { this.line++; this.pos++; }
      else if (c === ' ' || c === '\t' || c === '\r' || c === '\f') { this.pos++; }
      else if (c === '#') {
        // #include وغيرها: نتجاهل السطر كله
        while (this.pos < src.length && src.charAt(this.pos) !== '\n') this.pos++;
      } else if (c === '/' && this.pos + 1 < src.length &&
          src.charAt(this.pos + 1) === '/') {
        while (this.pos < src.length && src.charAt(this.pos) !== '\n') this.pos++;
      } else if (c === '/' && this.pos + 1 < src.length &&
          src.charAt(this.pos + 1) === '*') {
        var startLine = this.line;
        this.pos += 2;
        var closed = false;
        while (this.pos < src.length) {
          if (src.charAt(this.pos) === '\n') this.line++;
          if (src.charAt(this.pos) === '*' && this.pos + 1 < src.length &&
              src.charAt(this.pos + 1) === '/') {
            this.pos += 2;
            closed = true;
            break;
          }
          this.pos++;
        }
        if (!closed) throw err('التعليق /* غير مغلق. أضف */ في نهايته.', startLine);
      } else {
        break;
      }
    }
  };

  Lexer.prototype.readNumber = function (tokLine) {
    var src = this.src;
    var start = this.pos;
    var isDouble = false;
    if (src.charAt(this.pos) === '0' && this.pos + 1 < src.length &&
        (src.charAt(this.pos + 1) === 'x' || src.charAt(this.pos + 1) === 'X')) {
      this.pos += 2;
      while (this.pos < src.length && isHex(src.charAt(this.pos))) this.pos++;
      this.skipNumberSuffix();
      return new Token('INT_LIT', src.substring(start, this.pos), tokLine);
    }
    while (this.pos < src.length && isDigit(src.charAt(this.pos))) this.pos++;
    if (this.pos < src.length && src.charAt(this.pos) === '.') {
      isDouble = true;
      this.pos++;
      while (this.pos < src.length && isDigit(src.charAt(this.pos))) this.pos++;
    }
    if (this.pos < src.length &&
        (src.charAt(this.pos) === 'e' || src.charAt(this.pos) === 'E')) {
      var save = this.pos;
      this.pos++;
      if (this.pos < src.length &&
          (src.charAt(this.pos) === '+' || src.charAt(this.pos) === '-')) this.pos++;
      if (this.pos < src.length && isDigit(src.charAt(this.pos))) {
        isDouble = true;
        while (this.pos < src.length && isDigit(src.charAt(this.pos))) this.pos++;
      } else {
        this.pos = save;
      }
    }
    var text = src.substring(start, this.pos);
    // لاحقة مثل f أو l أو u: نتجاهلها، لكن f تجعل العدد عشريًا
    while (this.pos < src.length && 'fFlLuU'.indexOf(src.charAt(this.pos)) >= 0) {
      if (src.charAt(this.pos) === 'f' || src.charAt(this.pos) === 'F') isDouble = true;
      this.pos++;
    }
    return new Token(isDouble ? 'DOUBLE_LIT' : 'INT_LIT', text, tokLine);
  };

  Lexer.prototype.skipNumberSuffix = function () {
    while (this.pos < this.src.length &&
        'lLuU'.indexOf(this.src.charAt(this.pos)) >= 0) this.pos++;
  };

  function isHex(c) {
    return isDigit(c) || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F');
  }

  // pos عند الحرف بعد '\'
  Lexer.prototype.readEscape = function (tokLine, quote) {
    if (this.pos >= this.src.length) {
      throw err(quote === '"' ? 'النص غير مغلق. أضف علامة " في نهايته.'
        : "الحرف غير مغلق. أضف علامة ' في نهايته.", tokLine);
    }
    var e = this.src.charAt(this.pos++);
    switch (e) {
      case 'n': return '\n';
      case 't': return '\t';
      case 'r': return '\r';
      case '0': return '\0';
      case '\\': return '\\';
      case '"': return '"';
      case "'": return "'";
      default: return e;
    }
  };

  Lexer.prototype.readString = function (tokLine) {
    var src = this.src;
    this.pos++; // "
    var sb = '';
    while (this.pos < src.length) {
      var c = src.charAt(this.pos);
      if (c === '"') { this.pos++; return sb; }
      if (c === '\n') break;
      if (c === '\\') { this.pos++; sb += this.readEscape(tokLine, '"'); }
      else { sb += c; this.pos++; }
    }
    throw err('النص غير مغلق. أضف علامة " في نهايته.', tokLine);
  };

  Lexer.prototype.readCharLiteral = function (tokLine) {
    var src = this.src;
    this.pos++; // '
    if (this.pos >= src.length || src.charAt(this.pos) === '\n') {
      throw err("الحرف غير مغلق. أضف علامة ' في نهايته.", tokLine);
    }
    var value;
    if (src.charAt(this.pos) === '\\') {
      this.pos++;
      value = this.readEscape(tokLine, "'");
    } else {
      value = src.charAt(this.pos++);
    }
    // نتسامح مع أكثر من حرف داخل '' بأخذ الأول وتجاوز الباقي حتى الإغلاق
    while (this.pos < src.length && src.charAt(this.pos) !== "'" &&
        src.charAt(this.pos) !== '\n') this.pos++;
    if (this.pos >= src.length || src.charAt(this.pos) !== "'") {
      throw err("الحرف غير مغلق. أضف علامة ' في نهايته.", tokLine);
    }
    this.pos++; // '
    return value;
  };

  Lexer.prototype.readSymbol = function (tokLine) {
    var multi = ['<<', '>>', '<=', '>=', '==', '!=', '&&', '||',
      '++', '--', '+=', '-=', '*=', '/=', '%=', '::', '->'];
    for (var k = 0; k < multi.length; k++) {
      if (this.src.startsWith(multi[k], this.pos)) {
        this.pos += multi[k].length;
        return new Token('SYMBOL', multi[k], tokLine);
      }
    }
    var c = this.src.charAt(this.pos);
    if ('+-*/%<>=!;,(){}[]:?.&|^~'.indexOf(c) >= 0) {
      this.pos++;
      return new Token('SYMBOL', c, tokLine);
    }
    throw err('رمز غير مفهوم: «' + c + '». راجع هذا الموضع في الكود.', tokLine);
  };

  // ================================================================
  // المحلل النحوي (Parser)
  // الجملة Stmt دالة (interp) -> 'NORMAL'|'BREAK'|'CONTINUE'|'RETURN'
  // والتعبير Expr دالة (interp) -> Value
  // ================================================================

  function Parser(tokens) {
    this.tokens = tokens;
    this.idx = 0;
    this.loopDepth = 0;
    this.switchDepth = 0;
  }

  Parser.prototype.peek = function () {
    return this.tokens[Math.min(this.idx, this.tokens.length - 1)];
  };
  Parser.prototype.peekAt = function (ahead) {
    return this.tokens[Math.min(this.idx + ahead, this.tokens.length - 1)];
  };
  Parser.prototype.next = function () {
    var t = this.peek();
    if (this.idx < this.tokens.length - 1) this.idx++;
    return t;
  };
  Parser.prototype.atEof = function () { return this.peek().type === 'EOF'; };
  Parser.prototype.matchSym = function (s) {
    if (this.peek().isSym(s)) { this.next(); return true; }
    return false;
  };
  Parser.prototype.matchIdent = function (s) {
    if (this.peek().isIdent(s)) { this.next(); return true; }
    return false;
  };
  Parser.prototype.expectSym = function (s, message) {
    if (!this.matchSym(s)) {
      var t = this.peek();
      throw err(message + ' (وجدت ' + t.describe() + ' بدلًا من ذلك).', t.line);
    }
  };
  Parser.prototype.expectSemicolon = function () {
    if (!this.matchSym(';')) {
      throw err('يبدو أن الفاصلة المنقوطة (;) ناقصة في نهاية الجملة السابقة.',
        this.peek().line);
    }
  };

  // ---------- البرنامج كله ----------

  Parser.prototype.parseProgram = function () {
    var program = { globals: [], mainBody: null };
    var snippet = null;
    while (!this.atEof()) {
      var t = this.peek();
      if (this.matchSym(';')) continue;
      if (t.isIdent('using')) { this.skipToSemicolon(); continue; }
      if (t.isIdent('class') || t.isIdent('struct') || t.isIdent('union') ||
          t.isIdent('template') || t.isIdent('typedef')) {
        throw unsupported('الكلاسات والهياكل', t.line);
      }
      if (t.isIdent('namespace')) {
        throw unsupported('مساحات الأسماء (namespace)', t.line);
      }
      if (this.isTypeStart(t)) {
        // دالة؟ النوع ثم اسم ثم (
        var save = this.idx;
        this.parseType();
        var name = this.peek();
        if (name.type === 'IDENT' && this.peekAt(1).isSym('(')) {
          this.next(); // الاسم
          if (name.text !== 'main') {
            throw unsupported('الدوال المعرفة من المستخدم مثل «' + name.text + '»',
              name.line);
          }
          if (program.mainBody !== null) {
            throw err('توجد دالتا main في البرنامج. اترك واحدة فقط.', name.line);
          }
          this.skipParenthesized();
          // تجاهل const بعد قائمة المعاملات إن وجدت
          this.matchIdent('const');
          if (!this.peek().isSym('{')) {
            throw err('يبدو أن القوس { ناقص بعد int main().', this.peek().line);
          }
          program.mainBody = this.parseBlock();
          continue;
        }
        this.idx = save;
        program.globals.push(this.parseDeclaration());
        continue;
      }
      // لا يوجد main حتى الآن وجملة عادية: نسمح بتشغيل مقطع كود بدون main
      if (program.mainBody === null && snippet === null) {
        snippet = [];
      }
      if (snippet !== null) {
        snippet.push(this.parseStatement());
      } else {
        throw err('لم أفهم هذه الجملة خارج الدالة main: ' + t.describe() +
          '. ضع أوامر البرنامج داخل int main() { ... }.', t.line);
      }
    }
    if (program.mainBody === null) {
      if (snippet !== null && snippet.length > 0) {
        var body = snippet;
        program.mainBody = function (interp) {
          interp.pushScope();
          try {
            for (var i = 0; i < body.length; i++) {
              var f = body[i](interp);
              if (f === 'RETURN') return 'RETURN';
            }
            return 'NORMAL';
          } finally {
            interp.popScope();
          }
        };
      } else {
        throw err('لم أجد الدالة الرئيسية في البرنامج. ' +
          'ابدأ بـ int main() { ثم اكتب الأوامر ثم }.', 0);
      }
    }
    return program;
  };

  Parser.prototype.skipToSemicolon = function () {
    while (!this.atEof() && !this.peek().isSym(';')) this.next();
    this.expectSemicolon();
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

  // ---------- الأنواع ----------

  Parser.prototype.isTypeStart = function (t) {
    if (t.type !== 'IDENT') return false;
    switch (t.text) {
      case 'int': case 'double': case 'float': case 'char': case 'string':
      case 'bool': case 'const': case 'long': case 'short': case 'unsigned':
      case 'signed': case 'void': case 'auto':
        return true;
      default:
        return false;
    }
  };

  Parser.prototype.parseType = function () {
    var info = { kind: 'INT', isConst: false };
    var sawType = false;
    while (this.peek().type === 'IDENT') {
      var w = this.peek().text;
      switch (w) {
        case 'const': info.isConst = true; this.next(); break;
        case 'int': case 'long': case 'short': case 'unsigned': case 'signed':
          info.kind = 'INT'; sawType = true; this.next(); break;
        case 'double': case 'float':
          info.kind = 'DOUBLE'; sawType = true; this.next(); break;
        case 'char': info.kind = 'CHAR'; sawType = true; this.next(); break;
        case 'string': info.kind = 'STRING'; sawType = true; this.next(); break;
        case 'bool': info.kind = 'BOOL'; sawType = true; this.next(); break;
        case 'void': info.kind = 'INT'; sawType = true; this.next(); break;
        case 'auto':
          throw err('النوع auto غير مدعوم هنا. اكتب النوع صراحة مثل int أو double.',
            this.peek().line);
        default:
          if (!sawType && !info.isConst) {
            throw err('نوع غير معروف: «' + w + '».', this.peek().line);
          }
          return info;
      }
    }
    return info;
  };

  // ---------- التصريحات ----------

  // يقرأ تصريحًا كاملًا مع الفاصلة المنقوطة: int a = 5, b;
  Parser.prototype.parseDeclaration = function () {
    var type = this.parseType();
    var decls = [];
    for (;;) {
      decls.push(this.parseDeclarator(type));
      if (!this.matchSym(',')) break;
    }
    this.expectSemicolon();
    return function (interp) {
      for (var i = 0; i < decls.length; i++) decls[i].declare(interp);
      return 'NORMAL';
    };
  };

  Parser.prototype.parseDeclarator = function (type) {
    if (this.peek().isSym('*') || this.peek().isSym('&')) {
      throw unsupported('المؤشرات والمراجع', this.peek().line);
    }
    var name = this.peek();
    if (name.type !== 'IDENT' || this.isKeyword(name.text)) {
      throw err('كنت أتوقع اسم متغير بعد النوع، لكن وجدت ' + name.describe() + '.',
        name.line);
    }
    this.next();
    var d = {
      name: name.text,
      type: type.kind,
      isConst: type.isConst,
      init: null,
      line: name.line,
      declare: function (interp) {
        var v = d.init !== null
          ? d.init(interp).convertTo(d.type, d.line)
          : defaultOf(d.type);
        interp.declare(d.name, new Var(d.type, d.isConst, v), d.line);
      }
    };
    if (this.peek().isSym('[')) {
      throw unsupported('المصفوفات', this.peek().line);
    }
    if (this.matchSym('=')) {
      if (this.peek().isSym('{')) { // int a = {5};
        this.next();
        d.init = this.parseExpression();
        this.expectSym('}', 'يبدو أن القوس } ناقص.');
      } else {
        d.init = this.parseAssignment();
      }
    } else if (this.peek().isSym('(')) { // string s("hi");
      this.next();
      if (!this.peek().isSym(')')) d.init = this.parseExpression();
      this.expectSym(')', 'يبدو أن القوس ) ناقص.');
    } else if (this.peek().isSym('{')) { // int a{5};
      this.next();
      if (!this.peek().isSym('}')) d.init = this.parseExpression();
      this.expectSym('}', 'يبدو أن القوس } ناقص.');
    }
    return d;
  };

  Parser.prototype.isKeyword = function (w) {
    switch (w) {
      case 'int': case 'double': case 'float': case 'char': case 'string':
      case 'bool': case 'const': case 'if': case 'else': case 'for':
      case 'while': case 'do': case 'switch': case 'case': case 'default':
      case 'break': case 'continue': case 'return': case 'void': case 'long':
      case 'short': case 'unsigned': case 'signed': case 'class': case 'struct':
      case 'using': case 'namespace': case 'true': case 'false':
        return true;
      default:
        return false;
    }
  };

  // ---------- الجمل ----------

  Parser.prototype.parseBlock = function () {
    var open = this.peek();
    this.expectSym('{', 'يبدو أن القوس { ناقص.');
    var body = [];
    while (!this.atEof() && !this.peek().isSym('}')) {
      body.push(this.parseStatement());
    }
    if (this.atEof()) {
      throw err('القوس { غير مغلق. أضف } في نهاية الكتلة.', open.line);
    }
    this.next(); // }
    return function (interp) {
      interp.pushScope();
      try {
        for (var i = 0; i < body.length; i++) {
          var f = body[i](interp);
          if (f !== 'NORMAL') return f;
        }
        return 'NORMAL';
      } finally {
        interp.popScope();
      }
    };
  };

  // جملة داخل نطاقها الخاص (لأجسام if والحلقات بدون أقواس)
  function scoped(inner) {
    return function (interp) {
      interp.pushScope();
      try {
        return inner(interp);
      } finally {
        interp.popScope();
      }
    };
  }

  Parser.prototype.parseStatement = function () {
    var t = this.peek();
    if (t.isSym('{')) return this.parseBlock();
    if (this.matchSym(';')) return function () { return 'NORMAL'; };

    if (t.type === 'IDENT') {
      switch (t.text) {
        case 'if': return this.parseIf();
        case 'for': return this.parseFor();
        case 'while': return this.parseWhile();
        case 'do': return this.parseDoWhile();
        case 'switch': return this.parseSwitch();
        case 'break':
          if (this.loopDepth === 0 && this.switchDepth === 0) {
            throw err('«break» تُستخدم داخل حلقة أو switch فقط.', t.line);
          }
          this.next(); this.expectSemicolon();
          return function () { return 'BREAK'; };
        case 'continue':
          if (this.loopDepth === 0) {
            throw err('«continue» تُستخدم داخل حلقة فقط.', t.line);
          }
          this.next(); this.expectSemicolon();
          return function () { return 'CONTINUE'; };
        case 'return': {
          this.next();
          var value = this.peek().isSym(';') ? null : this.parseExpression();
          this.expectSemicolon();
          return function (interp) {
            if (value !== null) value(interp);
            return 'RETURN';
          };
        }
        case 'case': case 'default':
          throw err('«' + t.text + '» لا تُستخدم إلا داخل switch.', t.line);
        case 'class': case 'struct': case 'template': case 'typedef':
          throw unsupported('الكلاسات والهياكل', t.line);
        case 'using':
          this.skipToSemicolon();
          return function () { return 'NORMAL'; };
        case 'cout': case 'cerr':
          return this.parseCout();
        case 'cin':
          return this.parseCin();
        case 'std':
          if (this.peekAt(1).isSym('::') && this.peekAt(2).type === 'IDENT') {
            var member = this.peekAt(2).text;
            if (member === 'cout' || member === 'cerr') return this.parseCout();
            if (member === 'cin') return this.parseCin();
          }
          break;
        default:
          break;
      }
    }

    if (this.isTypeStart(t)) {
      // تصريح إذا جاء بعد النوع اسم متغير (أو * / & للمؤشرات)
      var after = this.peekAt(1);
      var looksDecl = t.isIdent('const') ||
        after.type === 'IDENT' ||
        after.isSym('*') || after.isSym('&');
      // const int x: النوع يمتد لأكثر من كلمة
      if (t.isIdent('const') && this.isTypeStart(after)) looksDecl = true;
      if (looksDecl) return this.parseDeclaration();
    }

    // جملة تعبير: إسناد، ++، إلخ (قد تكون مفصولة بفواصل)
    var exprs = [this.parseExpression()];
    while (this.matchSym(',')) exprs.push(this.parseExpression());
    this.expectSemicolon();
    return function (interp) {
      for (var i = 0; i < exprs.length; i++) exprs[i](interp);
      return 'NORMAL';
    };
  };

  Parser.prototype.parseCondition = function (construct) {
    this.expectSym('(', 'يبدو أن القوس ( ناقص بعد ' + construct + '.');
    var cond = this.parseExpression();
    this.expectSym(')', 'يبدو أن القوس ) ناقص بعد شرط ' + construct + '.');
    return cond;
  };

  Parser.prototype.parseIf = function () {
    var kw = this.next(); // if
    var cond = this.parseCondition('if');
    var thenBranch = scoped(this.parseStatement());
    var elseBranch = null;
    if (this.matchIdent('else')) {
      elseBranch = scoped(this.parseStatement());
    }
    return function (interp) {
      interp.tick(kw.line);
      if (cond(interp).truthy()) return thenBranch(interp);
      if (elseBranch !== null) return elseBranch(interp);
      return 'NORMAL';
    };
  };

  Parser.prototype.parseWhile = function () {
    var kw = this.next(); // while
    var cond = this.parseCondition('while');
    this.loopDepth++;
    var body = scoped(this.parseStatement());
    this.loopDepth--;
    return function (interp) {
      for (;;) {
        interp.tick(kw.line);
        if (!cond(interp).truthy()) break;
        var f = body(interp);
        if (f === 'BREAK') break;
        if (f === 'RETURN') return 'RETURN';
      }
      return 'NORMAL';
    };
  };

  Parser.prototype.parseDoWhile = function () {
    var kw = this.next(); // do
    this.loopDepth++;
    var body = scoped(this.parseStatement());
    this.loopDepth--;
    if (!this.matchIdent('while')) {
      throw err('حلقة do تحتاج while في نهايتها: do { ... } while (الشرط);',
        this.peek().line);
    }
    var cond = this.parseCondition('while');
    this.expectSemicolon();
    return function (interp) {
      for (;;) {
        interp.tick(kw.line);
        var f = body(interp);
        if (f === 'BREAK') break;
        if (f === 'RETURN') return 'RETURN';
        if (!cond(interp).truthy()) break;
      }
      return 'NORMAL';
    };
  };

  Parser.prototype.parseFor = function () {
    var kw = this.next(); // for
    this.expectSym('(', 'يبدو أن القوس ( ناقص بعد for.');
    var init = null;
    if (this.matchSym(';')) {
      init = null;
    } else if (this.isTypeStart(this.peek()) &&
        (this.peekAt(1).type === 'IDENT' || this.peek().isIdent('const'))) {
      init = this.parseDeclaration(); // تستهلك الفاصلة المنقوطة
    } else {
      var initExprs = [this.parseExpression()];
      while (this.matchSym(',')) initExprs.push(this.parseExpression());
      this.expectSemicolon();
      init = function (interp) {
        for (var i = 0; i < initExprs.length; i++) initExprs[i](interp);
        return 'NORMAL';
      };
    }
    var cond = null;
    if (!this.peek().isSym(';')) cond = this.parseExpression();
    this.expectSemicolon();
    var update = [];
    if (!this.peek().isSym(')')) {
      update.push(this.parseExpression());
      while (this.matchSym(',')) update.push(this.parseExpression());
    }
    this.expectSym(')', 'يبدو أن القوس ) ناقص في نهاية for.');
    this.loopDepth++;
    var body = scoped(this.parseStatement());
    this.loopDepth--;
    return function (interp) {
      interp.pushScope(); // متغير for محلي للحلقة
      try {
        if (init !== null) init(interp);
        for (;;) {
          interp.tick(kw.line);
          if (cond !== null && !cond(interp).truthy()) break;
          var f = body(interp);
          if (f === 'BREAK') break;
          if (f === 'RETURN') return 'RETURN';
          for (var i = 0; i < update.length; i++) update[i](interp);
        }
        return 'NORMAL';
      } finally {
        interp.popScope();
      }
    };
  };

  Parser.prototype.parseSwitch = function () {
    var kw = this.next(); // switch
    var value = this.parseCondition('switch');
    this.expectSym('{', 'يبدو أن القوس { ناقص بعد switch.');
    this.switchDepth++;
    var groups = [];
    var current = { label: null, isDefault: false, isPreamble: true, body: [] };
    groups.push(current);
    while (!this.atEof() && !this.peek().isSym('}')) {
      if (this.matchIdent('case')) {
        var label = this.parseExpression();
        this.expectSym(':', 'يبدو أن النقطتين (:) ناقصتان بعد case.');
        current = { label: label, isDefault: false, isPreamble: false, body: [] };
        groups.push(current);
      } else if (this.matchIdent('default')) {
        this.expectSym(':', 'يبدو أن النقطتين (:) ناقصتان بعد default.');
        current = { label: null, isDefault: true, isPreamble: false, body: [] };
        groups.push(current);
      } else {
        current.body.push(this.parseStatement());
      }
    }
    if (this.atEof()) {
      throw err('القوس { الخاص بـ switch غير مغلق. أضف } في نهايته.', kw.line);
    }
    this.next(); // }
    this.switchDepth--;
    return function (interp) {
      interp.tick(kw.line);
      var v = value(interp);
      var start = -1;
      var defaultIdx = -1;
      for (var i = 0; i < groups.length; i++) {
        var g = groups[i];
        if (g.isDefault) defaultIdx = i;
        if (g.label !== null && valuesEqual(v, g.label(interp))) {
          start = i;
          break;
        }
      }
      if (start < 0) start = defaultIdx;
      if (start < 0) return 'NORMAL';
      interp.pushScope();
      try {
        // تنفيذ من الحالة المطابقة مع السقوط (fallthrough) حتى break
        for (var j = start; j < groups.length; j++) {
          var stmts = groups[j].body;
          for (var k = 0; k < stmts.length; k++) {
            var f = stmts[k](interp);
            if (f === 'BREAK') return 'NORMAL';
            if (f === 'CONTINUE') return 'CONTINUE';
            if (f === 'RETURN') return 'RETURN';
          }
        }
        return 'NORMAL';
      } finally {
        interp.popScope();
      }
    };
  };

  Parser.prototype.parseCout = function () {
    var kw = this.next(); // cout أو std
    if (kw.isIdent('std')) { this.next(); this.next(); } // :: cout
    var parts = [];
    if (!this.peek().isSym('<<')) {
      throw err('بعد cout نكتب << ثم ما نريد طباعته، مثل: cout << "مرحبًا";',
        this.peek().line);
    }
    while (this.matchSym('<<')) {
      parts.push(this.parseAssignment());
    }
    this.expectSemicolon();
    return function (interp) {
      interp.tick(kw.line);
      for (var i = 0; i < parts.length; i++) {
        interp.appendOutput(parts[i](interp).format(), kw.line);
      }
      return 'NORMAL';
    };
  };

  Parser.prototype.parseCin = function () {
    var kw = this.next(); // cin أو std
    if (kw.isIdent('std')) { this.next(); this.next(); } // :: cin
    var names = [];
    var lines = [];
    if (!this.peek().isSym('>>')) {
      throw err('بعد cin نكتب >> ثم اسم المتغير، مثل: cin >> x;', this.peek().line);
    }
    while (this.matchSym('>>')) {
      var name = this.peek();
      if (name.isIdent('std') && this.peekAt(1).isSym('::')) {
        this.next(); this.next();
        name = this.peek();
      }
      if (name.type !== 'IDENT' || this.isKeyword(name.text)) {
        throw err('بعد >> في cin نكتب اسم متغير لاستقبال الإدخال، لكن وجدت ' +
          name.describe() + '.', name.line);
      }
      this.next();
      names.push(name.text);
      lines.push(name.line);
    }
    this.expectSemicolon();
    return function (interp) {
      interp.tick(kw.line);
      for (var i = 0; i < names.length; i++) {
        interp.readInput(names[i], lines[i]);
      }
      return 'NORMAL';
    };
  };

  // ---------- التعبيرات ----------

  Parser.prototype.parseExpression = function () {
    return this.parseAssignment();
  };

  Parser.prototype.parseAssignment = function () {
    var left = this.parseTernary();
    var t = this.peek();
    if (t.type === 'SYMBOL' && (t.text === '=' || t.text === '+=' ||
        t.text === '-=' || t.text === '*=' || t.text === '/=' ||
        t.text === '%=')) {
      this.next();
      if (!left.isVarExpr) {
        throw err('الإسناد يكون لمتغير فقط، مثل: x = 5;', t.line);
      }
      var name = left.varName;
      var line = left.varLine;
      var op = t.text;
      var right = this.parseAssignment();
      return function (interp) {
        return interp.assign(name, op, right(interp), line);
      };
    }
    return left;
  };

  Parser.prototype.parseTernary = function () {
    var cond = this.parseOr();
    if (this.matchSym('?')) {
      var thenE = this.parseExpression();
      this.expectSym(':', 'يبدو أن النقطتين (:) ناقصتان في التعبير الشرطي ? :.');
      var elseE = this.parseTernary();
      return function (interp) {
        return cond(interp).truthy() ? thenE(interp) : elseE(interp);
      };
    }
    return cond;
  };

  Parser.prototype.parseOr = function () {
    var left = this.parseAnd();
    while (this.peek().isSym('||')) {
      this.next();
      var right = this.parseAnd();
      left = (function (l, r) {
        return function (interp) {
          if (l(interp).truthy()) return ofBool(true);
          return ofBool(r(interp).truthy());
        };
      })(left, right);
    }
    return left;
  };

  Parser.prototype.parseAnd = function () {
    var left = this.parseEquality();
    while (this.peek().isSym('&&')) {
      this.next();
      var right = this.parseEquality();
      left = (function (l, r) {
        return function (interp) {
          if (!l(interp).truthy()) return ofBool(false);
          return ofBool(r(interp).truthy());
        };
      })(left, right);
    }
    return left;
  };

  Parser.prototype.parseEquality = function () {
    var left = this.parseRelational();
    while (this.peek().isSym('==') || this.peek().isSym('!=')) {
      var op = this.next();
      var right = this.parseRelational();
      left = (function (l, r, o) {
        return function (interp) {
          var eq = valuesEqual(l(interp), r(interp));
          return ofBool(o.text === '==' ? eq : !eq);
        };
      })(left, right, op);
    }
    return left;
  };

  Parser.prototype.parseRelational = function () {
    var left = this.parseAdditive();
    while (this.peek().isSym('<') || this.peek().isSym('>') ||
        this.peek().isSym('<=') || this.peek().isSym('>=')) {
      var op = this.next();
      var right = this.parseAdditive();
      left = (function (l, r, o) {
        return function (interp) {
          return ofBool(compare(l(interp), r(interp), o.text, o.line));
        };
      })(left, right, op);
    }
    return left;
  };

  Parser.prototype.parseAdditive = function () {
    var left = this.parseMultiplicative();
    while (this.peek().isSym('+') || this.peek().isSym('-')) {
      var op = this.next();
      var right = this.parseMultiplicative();
      left = (function (l, r, o) {
        return function (interp) {
          return arith(l(interp), r(interp), o.text, o.line);
        };
      })(left, right, op);
    }
    return left;
  };

  Parser.prototype.parseMultiplicative = function () {
    var left = this.parseUnary();
    while (this.peek().isSym('*') || this.peek().isSym('/') ||
        this.peek().isSym('%')) {
      var op = this.next();
      var right = this.parseUnary();
      left = (function (l, r, o) {
        return function (interp) {
          return arith(l(interp), r(interp), o.text, o.line);
        };
      })(left, right, op);
    }
    return left;
  };

  Parser.prototype.parseUnary = function () {
    var t = this.peek();
    if (t.isSym('-') || t.isSym('+') || t.isSym('!')) {
      this.next();
      var operand = this.parseUnary();
      return function (interp) {
        var v = operand(interp);
        if (t.text === '!') return ofBool(!v.truthy());
        if (!v.isNumeric()) {
          throw err('لا يمكن تطبيق «' + t.text + '» على نص.', t.line);
        }
        if (t.text === '+') {
          return v.isDouble() ? v : ofInt(v.toLong());
        }
        return v.isDouble() ? ofDouble(-v.toDouble()) : ofInt(-v.toLong());
      };
    }
    if (t.isSym('++') || t.isSym('--')) {
      this.next();
      var opnd = this.parseUnary();
      if (!opnd.isVarExpr) {
        throw err('«' + t.text + '» تُستخدم مع متغير فقط، مثل: ' + t.text + 'x;',
          t.line);
      }
      var delta = t.text === '++' ? 1 : -1;
      var vname = opnd.varName;
      var vline = opnd.varLine;
      return function (interp) {
        return interp.incDec(vname, delta, true, vline);
      };
    }
    if (t.isSym('&') || t.isSym('*')) {
      throw unsupported('المؤشرات', t.line);
    }
    if (t.isIdent('sizeof')) {
      this.next();
      this.expectSym('(', 'يبدو أن القوس ( ناقص بعد sizeof.');
      if (this.isTypeStart(this.peek())) {
        var type = this.parseType();
        var size = type.kind === 'DOUBLE' ? 8 : type.kind === 'CHAR' ? 1 : 4;
        this.expectSym(')', 'يبدو أن القوس ) ناقص بعد sizeof.');
        return function () { return ofInt(size); };
      }
      var e = this.parseExpression();
      // تُقيَّم لاحقًا للتحقق من وجود المتغير
      this.expectSym(')', 'يبدو أن القوس ) ناقص بعد sizeof.');
      return function (interp) {
        var v = e(interp);
        var s = v.kind === 'DOUBLE' ? 8 : v.kind === 'CHAR' ? 1
          : v.kind === 'STRING' ? v.s.length : 4;
        return ofInt(s);
      };
    }
    return this.parsePostfix();
  };

  Parser.prototype.parsePostfix = function () {
    var expr = this.parsePrimary();
    for (;;) {
      var t = this.peek();
      if (t.isSym('++') || t.isSym('--')) {
        this.next();
        if (!expr.isVarExpr) {
          throw err('«' + t.text + '» تُستخدم مع متغير فقط، مثل: x' + t.text + ';',
            t.line);
        }
        var delta = t.text === '++' ? 1 : -1;
        var vname = expr.varName;
        var vline = expr.varLine;
        expr = (function (n, d, ln) {
          return function (interp) { return interp.incDec(n, d, false, ln); };
        })(vname, delta, vline);
      } else if (t.isSym('[')) {
        throw unsupported('المصفوفات', t.line);
      } else if (t.isSym('.') || t.isSym('->')) {
        // ندعم فقط length()/size() للنصوص
        this.next();
        var member = this.peek();
        if (member.type === 'IDENT' &&
            (member.text === 'length' || member.text === 'size') &&
            this.peekAt(1).isSym('(') && this.peekAt(2).isSym(')')) {
          this.next(); this.next(); this.next();
          var base = expr;
          var mline = member.line;
          expr = (function (b, ln) {
            return function (interp) {
              var v = b(interp);
              if (v.kind !== 'STRING') {
                throw err('length() تُستخدم مع النصوص (string) فقط.', ln);
              }
              return ofInt(v.s.length);
            };
          })(base, mline);
        } else {
          throw unsupported('الأعضاء والكلاسات', t.line);
        }
      } else {
        break;
      }
    }
    return expr;
  };

  function varExpr(name, line) {
    var f = function (interp) {
      return interp.lookup(name, line).value;
    };
    f.isVarExpr = true;
    f.varName = name;
    f.varLine = line;
    return f;
  }

  var LONG_MAX = 9223372036854775807n;
  var LONG_MIN = -9223372036854775808n;

  // Long.parseLong بنفس صرامته: يرمي عند التجاوز أو الصيغة الخاطئة
  function parseLongStrict(text, radix) {
    var v;
    if (radix === 16) {
      if (!/^[0-9a-fA-F]+$/.test(text)) throw new Error('NumberFormat');
      v = BigInt('0x' + text);
    } else {
      if (!/^[+-]?[0-9]+$/.test(text)) throw new Error('NumberFormat');
      v = BigInt(text);
    }
    if (v > LONG_MAX || v < LONG_MIN) throw new Error('NumberFormat');
    return Number(v);
  }

  // Double.parseDouble بصيغه المقبولة الشائعة
  function parseDoubleStrict(text) {
    var m = /^[+-]?(NaN|Infinity)$/.exec(text);
    if (m) {
      if (m[1] === 'NaN') return NaN;
      return text.charAt(0) === '-' ? -Infinity : Infinity;
    }
    if (!/^[+-]?([0-9]+\.?[0-9]*|\.[0-9]+)([eE][+-]?[0-9]+)?[fFdD]?$/.test(text)) {
      throw new Error('NumberFormat');
    }
    return Number(text.replace(/[fFdD]$/, ''));
  }

  Parser.prototype.parsePrimary = function () {
    var t = this.peek();
    switch (t.type) {
      case 'INT_LIT': {
        this.next();
        var v;
        try {
          if (t.text.startsWith('0x') || t.text.startsWith('0X')) {
            v = parseLongStrict(t.text.substring(2), 16);
          } else {
            v = parseLongStrict(t.text, 10);
          }
        } catch (e) {
          throw err('العدد «' + t.text + '» كبير جدًا أو غير صحيح.', t.line);
        }
        return function () { return ofInt(v); };
      }
      case 'DOUBLE_LIT': {
        this.next();
        var dv;
        try {
          dv = parseDoubleStrict(t.text);
        } catch (e) {
          throw err('العدد العشري «' + t.text + '» غير صحيح.', t.line);
        }
        return function () { return ofDouble(dv); };
      }
      case 'STRING_LIT': {
        // دمج النصوص المتجاورة: "أ" "ب"
        var sb = '';
        while (this.peek().type === 'STRING_LIT') sb += this.next().text;
        return function () { return ofString(sb); };
      }
      case 'CHAR_LIT': {
        this.next();
        var code = t.text.length === 0 ? 0 : t.text.charCodeAt(0);
        return function () { return ofChar(code); };
      }
      case 'SYMBOL':
        if (t.isSym('(')) {
          // تحويل نوع: (int)x
          if (this.isTypeStart(this.peekAt(1))) {
            var save = this.idx;
            this.next();
            var type = this.parseType();
            if (this.matchSym(')')) {
              var operand = this.parseUnary();
              var kind = type.kind;
              return function (interp) {
                return operand(interp).convertTo(kind, t.line);
              };
            }
            this.idx = save;
          }
          this.next();
          var inner = this.parseExpression();
          // تعبيرات مفصولة بفواصل داخل القوسين
          while (this.matchSym(',')) inner = this.parseExpression();
          this.expectSym(')', 'يبدو أن القوس ) ناقص.');
          return inner;
        }
        if (t.isSym('[')) throw unsupported('المصفوفات', t.line);
        throw err('كنت أتوقع قيمة أو متغيرًا، لكن وجدت ' + t.describe() + '.', t.line);
      case 'IDENT': {
        if (t.isIdent('true')) {
          this.next();
          return function () { return ofBool(true); };
        }
        if (t.isIdent('false')) {
          this.next();
          return function () { return ofBool(false); };
        }
        if (t.isIdent('endl')) {
          this.next();
          return function () { return endlValue(); };
        }
        if (t.isIdent('std') && this.peekAt(1).isSym('::')) {
          this.next(); this.next();
          var member = this.peek();
          if (member.type !== 'IDENT') {
            throw err('كنت أتوقع اسمًا بعد std::، لكن وجدت ' +
              member.describe() + '.', member.line);
          }
          // نعيد التحليل من اسم العضو نفسه (cout/cin/endl/...)
          return this.parsePrimary();
        }
        if (t.isIdent('new') || t.isIdent('delete')) {
          throw unsupported('المؤشرات والذاكرة الديناميكية', t.line);
        }
        if (this.isKeyword(t.text) && !this.isTypeStart(t)) {
          throw err('الكلمة «' + t.text + '» لا تُستخدم هنا. راجع هذا الموضع.',
            t.line);
        }
        this.next();
        if (this.peek().isSym('(')) {
          // استدعاء دالة: ندعم دوال رياضية بسيطة فقط
          return this.parseFunctionCall(t);
        }
        if (this.peek().isSym('[')) {
          throw unsupported('المصفوفات', this.peek().line);
        }
        return varExpr(t.text, t.line);
      }
      default:
        throw err('كنت أتوقع قيمة أو متغيرًا، لكن وجدت ' + t.describe() + '.', t.line);
    }
  };

  Parser.prototype.parseFunctionCall = function (name) {
    this.expectSym('(', 'يبدو أن القوس ( ناقص.');
    var args = [];
    if (!this.peek().isSym(')')) {
      args.push(this.parseAssignment());
      while (this.matchSym(',')) args.push(this.parseAssignment());
    }
    this.expectSym(')', 'يبدو أن القوس ) ناقص بعد استدعاء الدالة.');
    var fn = name.text;
    switch (fn) {
      case 'sqrt': case 'abs': case 'fabs': case 'pow':
      case 'floor': case 'ceil': case 'round':
        return function (interp) {
          if (args.length === 0) {
            throw err('الدالة ' + fn + ' تحتاج قيمة داخل القوسين.', name.line);
          }
          var a = args[0](interp).toDouble();
          switch (fn) {
            case 'sqrt':
              if (a < 0) {
                throw err('لا يمكن حساب الجذر التربيعي لعدد سالب.', name.line);
              }
              return ofDouble(Math.sqrt(a));
            case 'abs': case 'fabs':
              // كما في الأصل تمامًا: يُقيَّم الوسيط مرة ثانية لمعرفة نوعه
              return args[0](interp).isDouble() || fn === 'fabs'
                ? ofDouble(Math.abs(a))
                : ofInt(Math.abs(Math.trunc(a)));
            case 'pow':
              if (args.length < 2) {
                throw err('الدالة pow تحتاج قيمتين: pow(الأساس, الأس).', name.line);
              }
              return ofDouble(Math.pow(a, args[1](interp).toDouble()));
            case 'floor': return ofDouble(Math.floor(a));
            case 'ceil': return ofDouble(Math.ceil(a));
            default: return ofDouble(Math.round(a));
          }
        };
      default:
        throw unsupported('الدوال المعرفة من المستخدم مثل «' + fn + '»', name.line);
    }
  };

  // ================================================================
  // عمليات القيم
  // ================================================================

  function valuesEqual(a, b) {
    if (a.kind === 'STRING' || b.kind === 'STRING') {
      return a.format() === b.format();
    }
    if (a.isDouble() || b.isDouble()) return a.toDouble() === b.toDouble();
    return a.toLong() === b.toLong();
  }

  function compare(a, b, op, line) {
    var cmp;
    if (a.kind === 'STRING' || b.kind === 'STRING') {
      var sa = a.format();
      var sb = b.format();
      cmp = sa < sb ? -1 : sa > sb ? 1 : 0;
    } else if (a.isDouble() || b.isDouble()) {
      var da = a.toDouble();
      var db = b.toDouble();
      // Double.compare: NaN أكبر من كل شيء، و-0.0 أصغر من 0.0
      if (Number.isNaN(da) && Number.isNaN(db)) cmp = 0;
      else if (Number.isNaN(da)) cmp = 1;
      else if (Number.isNaN(db)) cmp = -1;
      else if (da === db) {
        cmp = (1 / da === 1 / db) ? 0 : (da === 0 && 1 / da < 0 ? -1 : 1);
      } else cmp = da < db ? -1 : 1;
    } else {
      var la = a.toLong();
      var lb = b.toLong();
      cmp = la < lb ? -1 : la > lb ? 1 : 0;
    }
    switch (op) {
      case '<': return cmp < 0;
      case '>': return cmp > 0;
      case '<=': return cmp <= 0;
      default: return cmp >= 0;
    }
  }

  function arith(a, b, op, line) {
    if (op === '+' && (a.kind === 'STRING' || b.kind === 'STRING')) {
      if (a.kind === 'ENDL' || b.kind === 'ENDL') {
        throw err('لا يمكن جمع endl مع قيمة أخرى.', line);
      }
      return ofString(a.format() + b.format());
    }
    if (!a.isNumeric() || !b.isNumeric()) {
      throw err('العملية «' + op + '» لا تُجرى على النصوص. ' +
        'لدمج نصين استخدم + فقط.', line);
    }
    var dbl = a.isDouble() || b.isDouble();
    switch (op) {
      case '+':
        return dbl ? ofDouble(a.toDouble() + b.toDouble())
          : ofInt(a.toLong() + b.toLong());
      case '-':
        return dbl ? ofDouble(a.toDouble() - b.toDouble())
          : ofInt(a.toLong() - b.toLong());
      case '*':
        return dbl ? ofDouble(a.toDouble() * b.toDouble())
          : ofInt(a.toLong() * b.toLong());
      case '/':
        if (dbl) {
          if (b.toDouble() === 0) throw err('لا يمكن القسمة على صفر.', line);
          return ofDouble(a.toDouble() / b.toDouble());
        }
        if (b.toLong() === 0) throw err('لا يمكن القسمة على صفر.', line);
        // قسمة صحيحة عند الطرفين int (تُحذف الكسور كما في ++C)
        return ofInt(Math.trunc(a.toLong() / b.toLong()));
      case '%':
        if (dbl) {
          // تسامح تعليمي: باقي عشري بدل خطأ ترجمة
          if (b.toDouble() === 0) {
            throw err('لا يمكن حساب باقي القسمة على صفر.', line);
          }
          return ofDouble(a.toDouble() % b.toDouble());
        }
        if (b.toLong() === 0) {
          throw err('لا يمكن حساب باقي القسمة على صفر.', line);
        }
        return ofInt(a.toLong() % b.toLong());
      default:
        throw err('عملية غير معروفة: «' + op + '».', line);
    }
  }

  // ================================================================
  // المنفذ (Interpreter)
  // ================================================================

  function Interpreter(inputs) {
    this.output = '';
    this.scopes = [];
    this.inputs = inputs == null ? '' : inputs;
    this.inputPos = 0;
    this.steps = 0;
  }

  Interpreter.prototype.execute = function (program) {
    this.pushScope(); // النطاق العام
    try {
      for (var i = 0; i < program.globals.length; i++) {
        program.globals[i](this);
      }
      program.mainBody(this);
    } finally {
      this.popScope();
    }
  };

  Interpreter.prototype.tick = function (line) {
    if (++this.steps > MAX_STEPS) {
      throw err('يبدو أن هناك حلقة لا تنتهي (تكرار لا يتوقف). ' +
        'راجع شرط الحلقة وتأكد أن المتغير يتغير داخلها حتى يتحقق شرط التوقف.',
        line);
    }
  };

  Interpreter.prototype.appendOutput = function (text, line) {
    if (this.output.length + text.length > MAX_OUTPUT) {
      var room = Math.max(0, MAX_OUTPUT - this.output.length);
      this.output += text.substring(0, Math.min(room, text.length));
      throw err('الناتج كبير جدًا، فتوقف البرنامج. ' +
        'يبدو أن هناك حلقة تطبع بلا توقف؛ راجع شرط الحلقة.', line);
    }
    this.output += text;
  };

  Interpreter.prototype.pushScope = function () { this.scopes.push(new Map()); };
  Interpreter.prototype.popScope = function () { this.scopes.pop(); };

  Interpreter.prototype.declare = function (name, varObj, line) {
    var top = this.scopes[this.scopes.length - 1];
    if (top.has(name)) {
      throw err('المتغير «' + name + '» معرّف من قبل في هذا الموضع. ' +
        'لا تعرّفه مرة ثانية؛ اكتب ' + name + ' = ... للإسناد فقط.', line);
    }
    top.set(name, varObj);
  };

  Interpreter.prototype.lookup = function (name, line) {
    for (var i = this.scopes.length - 1; i >= 0; i--) {
      var v = this.scopes[i].get(name);
      if (v !== undefined) return v;
    }
    throw err('المتغير «' + name + '» غير معرّف. ' +
      'عرّفه أولًا مثل: int ' + name + '; ثم استخدمه.', line);
  };

  Interpreter.prototype.assign = function (name, op, rhs, line) {
    var varObj = this.lookup(name, line);
    if (varObj.isConst) {
      throw err('المتغير «' + name + '» ثابت (const) ولا يمكن تغيير قيمته.', line);
    }
    var result;
    if (op === '=') {
      result = rhs;
    } else {
      result = arith(varObj.value, rhs, op.charAt(0), line);
    }
    varObj.value = result.convertTo(varObj.type, line);
    return varObj.value;
  };

  Interpreter.prototype.incDec = function (name, delta, prefix, line) {
    var varObj = this.lookup(name, line);
    if (varObj.isConst) {
      throw err('المتغير «' + name + '» ثابت (const) ولا يمكن تغيير قيمته.', line);
    }
    if (varObj.type === 'STRING' || varObj.type === 'BOOL') {
      throw err('«' + (delta > 0 ? '++' : '--') +
        '» تُستخدم مع المتغيرات العددية فقط.', line);
    }
    var old = varObj.value;
    var updated = varObj.type === 'DOUBLE'
      ? ofDouble(old.toDouble() + delta)
      : ofInt(old.toLong() + delta);
    varObj.value = updated.convertTo(varObj.type, line);
    return prefix ? varObj.value : old;
  };

  Interpreter.prototype.readInput = function (name, line) {
    var varObj = this.lookup(name, line);
    if (varObj.isConst) {
      throw err('المتغير «' + name + '» ثابت (const) ولا يمكن الإدخال فيه بـ cin.',
        line);
    }
    var inputs = this.inputs;
    // تخطي المسافات والأسطر
    while (this.inputPos < inputs.length &&
        /\s/.test(inputs.charAt(this.inputPos))) {
      this.inputPos++;
    }
    if (this.inputPos >= inputs.length) {
      throw err('البرنامج يحتاج إدخالًا للمتغير «' + name +
        '» لكن قيم الإدخال انتهت. اكتب قيمًا كافية في خانة الإدخال ' +
        '(قيمة لكل cin، مفصولة بمسافة أو سطر جديد).', line);
    }
    if (varObj.type === 'CHAR') {
      // كما في ++C: cin >> char يقرأ حرفًا واحدًا غير مسافة
      varObj.value = ofChar(inputs.charCodeAt(this.inputPos++));
      return;
    }
    var start = this.inputPos;
    while (this.inputPos < inputs.length &&
        !/\s/.test(inputs.charAt(this.inputPos))) {
      this.inputPos++;
    }
    var token = inputs.substring(start, this.inputPos);
    try {
      switch (varObj.type) {
        case 'INT':
          varObj.value = ofInt(parseLongStrict(token, 10));
          break;
        case 'DOUBLE':
          varObj.value = ofDouble(parseDoubleStrict(token));
          break;
        case 'BOOL':
          if (token === 'true' || token === '1') {
            varObj.value = ofBool(true);
          } else if (token === 'false' || token === '0') {
            varObj.value = ofBool(false);
          } else {
            throw new Error('NumberFormat');
          }
          break;
        default: // STRING: كلمة واحدة كما في ++C
          varObj.value = ofString(token);
          break;
      }
    } catch (e) {
      var typeName = varObj.type === 'DOUBLE' ? 'عددًا عشريًا'
        : varObj.type === 'BOOL' ? 'قيمة منطقية (0 أو 1)' : 'عددًا صحيحًا';
      throw err('قيمة الإدخال «' + token + '» لا تناسب المتغير «' + name +
        '»؛ البرنامج يتوقع ' + typeName + '.', line);
    }
  };

  // ================================================================
  // الواجهة العامة
  // ================================================================

  // يشغّل كود ++C مبسطًا. inputs قيم الإدخال لـ cin مفصولة بمسافات/أسطر.
  function run(code, inputs) {
    if (code == null || String(code).trim() === '') {
      return {
        output: '',
        error: 'لا يوجد كود لتشغيله. اكتب البرنامج أولًا ثم اضغط تشغيل.'
      };
    }
    var interp = new Interpreter(inputs == null ? '' : String(inputs));
    try {
      var tokens = new Lexer(String(code)).tokenize();
      var program = new Parser(tokens).parseProgram();
      interp.execute(program);
      return { output: interp.output, error: null };
    } catch (e) {
      if (e instanceof InterpError) {
        return { output: interp.output, error: e.format() };
      }
      if (e instanceof RangeError) {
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

  var root = typeof window !== 'undefined' ? window : globalThis;
  root.CppInterp = { run: run };
  root.CppExamples = EXAMPLES;
  root.CppCommands = COMMANDS;
  root.CppDefaultCode = DEFAULT_CODE;

  // لاختبارات Node فقط؛ لا أثر له في المتصفح
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      CppInterp: root.CppInterp,
      CppExamples: EXAMPLES,
      CppCommands: COMMANDS,
      CppDefaultCode: DEFAULT_CODE
    };
  }
})();
