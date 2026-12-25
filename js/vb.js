/*
 * محرر Visual Basic التعليمي للمتصفح — مصمم نماذج + مفسّر
 * منقول من تطبيق «منصة علوم الحاسوب» (VbInterpreter.java + VbDesignerActivity.java)
 * الصف الثاني الثانوي — الوحدة الخامسة: البرمجة بلغة فيجوال بيسك.
 *
 * الاستعمال:  <script src="js/vb.js"></script>
 *            VbApp.mount(document.getElementById('vb'));
 *
 * ملف واحد بلا أي اعتماد خارجي: CSS مضمّن ويُحقن تلقائيًا،
 * والحفظ التلقائي في localStorage.
 */
(function () {
  'use strict';

  /* ================================================================
   * أولًا: المفسّر (نقل أمين عن VbInterpreter.java)
   *
   * قرارات تعليمية موثقة كما في الأصل:
   * - المتغير غير المعرف يُنشأ تلقائيًا عند أول استعمال (Option Explicit Off)،
   *   وقيمته الابتدائية فارغة تعمل كـ 0 وكـ "".
   *   لكن اسم أداة غير موجودة مع خاصية (مثل Label9.Text) يعطي خطأ واضحًا.
   * - اللغة غير حساسة لحالة الأحرف، ومقارنة النصوص كذلك تسهيلًا على الطالب.
   * - IIf تقيّم الفرع المطلوب فقط، وAnd/Or تتوقفان مبكرًا مثل AndAlso/OrElse.
   * - Str لا تضيف مسافة في البداية كما تفعل VB الحقيقية للأعداد الموجبة.
   * - القسمة على صفر خطأ دائمًا برسالة عربية.
   * - إسناد عدد عشري إلى متغير Integer يقرّبه لأقرب عدد صحيح كما في VB.
   * - True قيمتها العددية -1 كما في فيجوال بيسك.
   * - حد خطوات التنفيذ 200000 خطوة حتى لا تعلّق الحلقات اللانهائية.
   * ================================================================ */

  var MAX_STEPS = 200000;
  var MAX_ITEMS_ADDED = 5000;
  var MAX_MESSAGES = 50;

  function InterpError(message, line) {
    this.message = message;
    this.line = line;
  }
  InterpError.prototype = Object.create(Error.prototype);
  InterpError.prototype.format = function () {
    if (this.line > 0) return 'خطأ في السطر ' + this.line + ': ' + this.message;
    return this.message;
  };
  function err(message, line) { return new InterpError(message, line); }

  /* يرميها المضيف برسالة عربية عندما لا تناسب الخاصية نوع الأداة. */
  function HostException(message) { this.message = message; }
  HostException.prototype = Object.create(Error.prototype);

  /* إشارة داخلية لإيقاف التنفيذ عند Me.Close(). */
  function ExitSignal() {}

  /* ---------- القيم ---------- */
  /* kind: 'empty' | 'number' | 'string' | 'bool' | 'color'  (argb عدد صحيح موقّع 32 بت كما في Java) */
  function vEmpty() { return { kind: 'empty', num: 0, str: '', bool: false, argb: 0, colorName: null }; }
  function vNum(v) { return { kind: 'number', num: v, str: null, bool: v !== 0, argb: 0, colorName: null }; }
  function vStr(v) { return { kind: 'string', num: 0, str: v == null ? '' : v, bool: false, argb: 0, colorName: null }; }
  function vBool(v) { return { kind: 'bool', num: v ? -1 : 0, str: null, bool: !!v, argb: 0, colorName: null }; }
  function vColor(argb, name) { return { kind: 'color', num: 0, str: null, bool: false, argb: argb | 0, colorName: name || null }; }

  function parseDoubleStrict(t) {
    if (!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?[fFdD]?$/.test(t)) return null;
    var v = parseFloat(t);
    return isNaN(v) ? null : v;
  }

  function toNumber(v, line) {
    switch (v.kind) {
      case 'empty': return 0;
      case 'number': return v.num;
      case 'bool': return v.bool ? -1 : 0;
      case 'string': {
        var t = v.str.trim();
        if (t === '') return 0;
        var n = parseDoubleStrict(t);
        if (n === null) {
          throw err('لا يمكن تحويل النص «' + v.str + '» إلى عدد. ' +
            'إذا كان النص من مربع نص استخدم Val لتحويله، مثل: Val(TextBox1.Text).', line);
        }
        return n;
      }
      default:
        throw err('لا يمكن استعمال اللون كعدد.', line);
    }
  }

  function toBool(v, line) {
    switch (v.kind) {
      case 'empty': return false;
      case 'bool': return v.bool;
      case 'number': return v.num !== 0;
      case 'string': {
        var t = v.str.trim();
        if (/^true$/i.test(t)) return true;
        if (/^false$/i.test(t) || t === '') return false;
        var n = parseDoubleStrict(t);
        if (n === null) {
          throw err('لا يمكن تحويل النص «' + v.str + '» إلى قيمة منطقية (True/False).', line);
        }
        return n !== 0;
      }
      default:
        throw err('لا يمكن استعمال اللون كشرط.', line);
    }
  }

  function toColor(v, line) {
    if (v.kind === 'color') return v.argb;
    if (v.kind === 'number') return v.num | 0;
    if (v.kind === 'string') {
      var c = COLORS[v.str.trim().toLowerCase()];
      if (c !== undefined) return c;
      throw err('اللون «' + v.str + '» غير معروف. اكتب اللون هكذا: Color.Blue أو Color.Red.', line);
    }
    throw err('هذه القيمة ليست لونًا. اكتب اللون هكذا: Color.Blue.', line);
  }

  /* الصورة النصية للقيمة (عند الإسناد إلى Text أو الدمج بـ &). */
  function formatVal(v) {
    switch (v.kind) {
      case 'empty': return '';
      case 'string': return v.str;
      case 'bool': return v.bool ? 'True' : 'False';
      case 'color': return v.colorName != null ? v.colorName : 'Color';
      default: return formatNumber(v.num);
    }
  }

  function formatNumber(v) {
    if (isNaN(v)) return 'NaN';
    if (!isFinite(v)) return v > 0 ? 'Infinity' : '-Infinity';
    if (v === 0) return '0';
    if (v === Math.floor(v) && Math.abs(v) < 1e15) return String(Math.trunc(v));
    var txt = v.toFixed(10);
    var end = txt.length;
    while (end > 0 && txt.charAt(end - 1) === '0') end--;
    if (end > 0 && txt.charAt(end - 1) === '.') end--;
    return txt.substring(0, end);
  }

  /* ألوان Color.X في فيجوال بيسك (قيم ARGB كما في System.Drawing). */
  var COLORS = {};
  (function () {
    var table = [
      ['blue', 0xFF0000FF], ['green', 0xFF008000], ['lime', 0xFF00FF00],
      ['red', 0xFFFF0000], ['yellow', 0xFFFFFF00], ['white', 0xFFFFFFFF],
      ['black', 0xFF000000], ['orange', 0xFFFFA500], ['pink', 0xFFFFC0CB],
      ['purple', 0xFF800080], ['gray', 0xFF808080], ['grey', 0xFF808080],
      ['cyan', 0xFF00FFFF], ['aqua', 0xFF00FFFF], ['magenta', 0xFFFF00FF],
      ['fuchsia', 0xFFFF00FF], ['brown', 0xFFA52A2A], ['lightblue', 0xFFADD8E6],
      ['lightgreen', 0xFF90EE90], ['darkblue', 0xFF00008B], ['darkgreen', 0xFF006400],
      ['darkred', 0xFF8B0000], ['gold', 0xFFFFD700], ['silver', 0xFFC0C0C0],
      ['navy', 0xFF000080], ['teal', 0xFF008080], ['maroon', 0xFF800000],
      ['olive', 0xFF808000], ['skyblue', 0xFF87CEEB], ['beige', 0xFFF5F5DC],
      ['coral', 0xFFFF7F50], ['violet', 0xFFEE82EE], ['indigo', 0xFF4B0082],
      ['turquoise', 0xFF40E0D0], ['salmon', 0xFFFA8072], ['khaki', 0xFFF0E68C],
      ['lavender', 0xFFE6E6FA], ['transparent', 0x00000000]
    ];
    for (var i = 0; i < table.length; i++) COLORS[table[i][0]] = table[i][1] | 0;
  })();

  /* ثوابت vb القديمة: vbBlue وvbCrLf وغيرها. */
  function vbConstant(lower) {
    switch (lower) {
      case 'vbcrlf': case 'vbnewline': return vStr('\r\n');
      case 'vbcr': return vStr('\r');
      case 'vblf': return vStr('\n');
      case 'vbtab': return vStr('\t');
      case 'vbblue': return vColor(0xFF0000FF, 'Blue');
      case 'vbgreen': return vColor(0xFF00FF00, 'Green');
      case 'vbred': return vColor(0xFFFF0000, 'Red');
      case 'vbyellow': return vColor(0xFFFFFF00, 'Yellow');
      case 'vbwhite': return vColor(0xFFFFFFFF, 'White');
      case 'vbblack': return vColor(0xFF000000, 'Black');
      case 'vbcyan': return vColor(0xFF00FFFF, 'Cyan');
      case 'vbmagenta': return vColor(0xFFFF00FF, 'Magenta');
      default: return null;
    }
  }

  /* ---------- المضيف (Host): بيئة الأدوات التي يتعامل معها الكود ---------- */
  function BaseHost() {}
  BaseHost.prototype.controlExists = function () { return false; };
  BaseHost.prototype.getText = function (name) { throw new HostException('الأداة «' + name + '» غير موجودة.'); };
  BaseHost.prototype.setText = function (name) { throw new HostException('الأداة «' + name + '» غير موجودة.'); };
  BaseHost.prototype.getChecked = function (name) { throw new HostException('الأداة «' + name + '» لا تملك خاصية Checked.'); };
  BaseHost.prototype.setChecked = function (name) { throw new HostException('الأداة «' + name + '» لا تملك خاصية Checked.'); };
  BaseHost.prototype.getBackColor = function () { return 0xFFFFFFFF | 0; };
  BaseHost.prototype.setBackColor = function (name) { throw new HostException('الأداة «' + name + '» غير موجودة.'); };
  BaseHost.prototype.getForeColor = function () { return 0xFF000000 | 0; };
  BaseHost.prototype.setForeColor = function (name) { throw new HostException('الأداة «' + name + '» غير موجودة.'); };
  BaseHost.prototype.itemsAdd = function (name) { throw new HostException('الأداة «' + name + '» لا تملك Items. خاصية Items للقوائم ComboBox وListBox فقط.'); };
  BaseHost.prototype.itemsClear = function (name) { throw new HostException('الأداة «' + name + '» لا تملك Items. خاصية Items للقوائم ComboBox وListBox فقط.'); };
  BaseHost.prototype.getItemsCount = function (name) { throw new HostException('الأداة «' + name + '» لا تملك Items.'); };
  BaseHost.prototype.getSelectedIndex = function (name) { throw new HostException('الأداة «' + name + '» لا تملك خاصية SelectedIndex.'); };
  BaseHost.prototype.setSelectedIndex = function (name) { throw new HostException('الأداة «' + name + '» لا تملك خاصية SelectedIndex.'); };
  BaseHost.prototype.getSelectedItem = function (name) { throw new HostException('الأداة «' + name + '» لا تملك خاصية SelectedItem.'); };
  BaseHost.prototype.setSelectedItem = function (name) { throw new HostException('الأداة «' + name + '» لا تملك خاصية SelectedItem.'); };
  BaseHost.prototype.getEnabled = function () { return true; };
  BaseHost.prototype.setEnabled = function (name) { throw new HostException('الأداة «' + name + '» غير موجودة.'); };
  BaseHost.prototype.getVisible = function () { return true; };
  BaseHost.prototype.setVisible = function (name) { throw new HostException('الأداة «' + name + '» غير موجودة.'); };
  BaseHost.prototype.getFormText = function () { return 'Form1'; };
  BaseHost.prototype.setFormText = function () {};
  BaseHost.prototype.getFormBackColor = function () { return 0xFFFFFFFF | 0; };
  BaseHost.prototype.setFormBackColor = function () {};
  BaseHost.prototype.getFormForeColor = function () { return 0xFF000000 | 0; };
  BaseHost.prototype.setFormForeColor = function () {};
  BaseHost.prototype.showMessage = function () {};
  BaseHost.prototype.onFormClose = function () {};

  /* بيئة أدوات وهمية في الذاكرة لاختبار المفسر (كما في الأصل MapHost). */
  function MapHost() {
    BaseHost.call(this);
    this.controls = {};   // الاسم بحروف صغيرة -> أداة
    this.messages = [];
    this.formText = 'Form1';
    this.formBackColor = 0xFFFFFFFF | 0;
    this.formForeColor = 0xFF000000 | 0;
    this.closed = false;
  }
  MapHost.prototype = Object.create(BaseHost.prototype);
  MapHost.prototype.addControl = function (name) {
    var c = {
      name: name, text: '', checked: false,
      backColor: 0xFFFFFFFF | 0, foreColor: 0xFF000000 | 0,
      items: [], selectedIndex: -1, enabled: true, visible: true
    };
    this.controls[name.toLowerCase()] = c;
    return c;
  };
  MapHost.prototype.get = function (name) { return this.controls[name.toLowerCase()] || null; };
  MapHost.prototype.require = function (name) {
    var c = this.get(name);
    if (!c) throw new HostException('الأداة «' + name + '» غير موجودة في النموذج.');
    return c;
  };
  MapHost.prototype.controlExists = function (name) { return this.get(name) !== null; };
  MapHost.prototype.getText = function (name) { return this.require(name).text; };
  MapHost.prototype.setText = function (name, value) { this.require(name).text = value; };
  MapHost.prototype.getChecked = function (name) { return this.require(name).checked; };
  MapHost.prototype.setChecked = function (name, value) { this.require(name).checked = value; };
  MapHost.prototype.getBackColor = function (name) { return this.require(name).backColor; };
  MapHost.prototype.setBackColor = function (name, argb) { this.require(name).backColor = argb; };
  MapHost.prototype.getForeColor = function (name) { return this.require(name).foreColor; };
  MapHost.prototype.setForeColor = function (name, argb) { this.require(name).foreColor = argb; };
  MapHost.prototype.itemsAdd = function (name, item) { this.require(name).items.push(item); };
  MapHost.prototype.itemsClear = function (name) {
    var c = this.require(name);
    c.items.length = 0;
    c.selectedIndex = -1;
  };
  MapHost.prototype.getItemsCount = function (name) { return this.require(name).items.length; };
  MapHost.prototype.getSelectedIndex = function (name) { return this.require(name).selectedIndex; };
  MapHost.prototype.setSelectedIndex = function (name, index) {
    var c = this.require(name);
    c.selectedIndex = index;
    if (index >= 0 && index < c.items.length) c.text = c.items[index];
  };
  MapHost.prototype.getSelectedItem = function (name) {
    var c = this.require(name);
    if (c.selectedIndex >= 0 && c.selectedIndex < c.items.length) return c.items[c.selectedIndex];
    return null;
  };
  MapHost.prototype.setSelectedItem = function (name, item) {
    var c = this.require(name);
    c.text = item;
    c.selectedIndex = -1;
    for (var i = 0; i < c.items.length; i++) {
      if (c.items[i].toLowerCase() === item.toLowerCase()) { c.selectedIndex = i; break; }
    }
  };
  MapHost.prototype.getEnabled = function (name) { return this.require(name).enabled; };
  MapHost.prototype.setEnabled = function (name, value) { this.require(name).enabled = value; };
  MapHost.prototype.getVisible = function (name) { return this.require(name).visible; };
  MapHost.prototype.setVisible = function (name, value) { this.require(name).visible = value; };
  MapHost.prototype.getFormText = function () { return this.formText; };
  MapHost.prototype.setFormText = function (value) { this.formText = value; };
  MapHost.prototype.getFormBackColor = function () { return this.formBackColor; };
  MapHost.prototype.setFormBackColor = function (argb) { this.formBackColor = argb; };
  MapHost.prototype.getFormForeColor = function () { return this.formForeColor; };
  MapHost.prototype.setFormForeColor = function (argb) { this.formForeColor = argb; };
  MapHost.prototype.showMessage = function (message) { this.messages.push(message); };
  MapHost.prototype.onFormClose = function () { this.closed = true; };

  /* ---------- المتغيرات وبيئة التنفيذ ---------- */
  /* نوع المتغير: 'any' | 'int' | 'double' | 'string' | 'bool' */
  function defaultOf(t) {
    switch (t) {
      case 'int': case 'double': return vNum(0);
      case 'string': return vStr('');
      case 'bool': return vBool(false);
      default: return vEmpty();
    }
  }
  function convertTo(v, t, line) {
    switch (t) {
      case 'int': return vNum(Math.round(toNumber(v, line)));
      case 'double': return vNum(toNumber(v, line));
      case 'string': return vStr(formatVal(v));
      case 'bool': return vBool(toBool(v, line));
      default: return v;
    }
  }

  /* تدفق التنفيذ: 'normal' | 'break' | 'continue' | 'return' */

  function Env(host) {
    this.host = host;
    this.vars = {};       // الاسم بحروف صغيرة -> {type, isConst, value}
    this.steps = 0;
    this.itemsAdded = 0;
    this.messagesShown = 0;
  }
  Env.prototype.tick = function (line) {
    if (++this.steps > MAX_STEPS) {
      throw err('البرنامج نفّذ خطوات كثيرة جدًا وتوقف. ' +
        'يبدو أن هناك حلقة لا تنتهي؛ تأكد أن شرط الحلقة يتحقق في النهاية ' +
        'وأن متغير الحلقة يتغير داخلها.', line);
    }
  };
  Env.prototype.getVar = function (name, line) {
    var v = this.vars[name.toLowerCase()];
    if (v) return v.value;
    if (this.host.controlExists(name)) {
      throw err('«' + name + '» أداة في النموذج، ولا تُستعمل وحدها. ' +
        'اكتب ' + name + '.Text للنص الظاهر عليها.', line);
    }
    /* متغير ضمني: يُنشأ تلقائيًا بقيمة فارغة (قرار موثق أعلى الملف) */
    var created = { type: 'any', isConst: false, value: vEmpty() };
    this.vars[name.toLowerCase()] = created;
    return created.value;
  };
  Env.prototype.setVar = function (name, value, line) {
    var key = name.toLowerCase();
    var v = this.vars[key];
    if (!v) {
      if (this.host.controlExists(name)) {
        throw err('«' + name + '» أداة في النموذج، ولا يمكن الإسناد إليها مباشرة. ' +
          'اكتب ' + name + '.Text = ... لتغيير النص الظاهر عليها.', line);
      }
      this.vars[key] = { type: 'any', isConst: false, value: value };
      return;
    }
    if (v.isConst) throw err('«' + name + '» ثابت (Const) ولا يمكن تغيير قيمته.', line);
    v.value = convertTo(value, v.type, line);
  };
  Env.prototype.declare = function (name, type, isConst, init, line) {
    var key = name.toLowerCase();
    var existing = this.vars[key];
    if (existing && existing.isConst && !isConst) {
      throw err('«' + name + '» ثابت (Const) ولا يمكن تغيير قيمته.', line);
    }
    if (existing && init === null && !isConst) {
      /* Dim داخل حلقة بدون قيمة ابتدائية: تبقى القيمة كما هي */
      if (type !== 'any') existing.type = type;
      return;
    }
    var v = init !== null ? convertTo(init, type, line) : defaultOf(type);
    this.vars[key] = { type: type, isConst: isConst, value: v };
  };
  Env.prototype.requireControl = function (name, line) {
    if (!this.host.controlExists(name)) {
      throw err('الأداة «' + name + '» غير موجودة في النموذج. ' +
        'تأكد من اسم الأداة (Name) في التصميم.', line);
    }
  };
  Env.prototype.getProp = function (name, prop, line) {
    var p = prop.toLowerCase();
    var host = this.host;
    if (name.toLowerCase() === 'me') {
      switch (p) {
        case 'text': return vStr(host.getFormText());
        case 'backcolor': return vColor(host.getFormBackColor(), null);
        case 'forecolor': return vColor(host.getFormForeColor(), null);
        default:
          throw err('النموذج (Me) لا يملك خاصية «' + prop + '» في هذه المحاكاة. ' +
            'الخصائص المتاحة: Text وBackColor وForeColor.', line);
      }
    }
    this.requireControl(name, line);
    try {
      switch (p) {
        case 'text': return vStr(host.getText(name));
        case 'checked': return vBool(host.getChecked(name));
        case 'backcolor': return vColor(host.getBackColor(name), null);
        case 'forecolor': return vColor(host.getForeColor(name), null);
        case 'selectedindex': return vNum(host.getSelectedIndex(name));
        case 'selecteditem': {
          var s = host.getSelectedItem(name);
          return s === null ? vEmpty() : vStr(s);
        }
        case 'enabled': return vBool(host.getEnabled(name));
        case 'visible': return vBool(host.getVisible(name));
        case 'name': return vStr(name);
        default:
          throw err('الخاصية «' + prop + '» غير مدعومة في هذه المحاكاة. ' +
            'الخصائص المتاحة: Text وChecked وBackColor وForeColor ' +
            'وSelectedIndex وSelectedItem وEnabled وVisible.', line);
      }
    } catch (e) {
      if (e instanceof HostException) throw err(e.message, line);
      throw e;
    }
  };
  Env.prototype.setProp = function (name, prop, value, line) {
    var p = prop.toLowerCase();
    var host = this.host;
    if (name.toLowerCase() === 'me') {
      switch (p) {
        case 'text': host.setFormText(formatVal(value)); return;
        case 'backcolor': host.setFormBackColor(toColor(value, line)); return;
        case 'forecolor': host.setFormForeColor(toColor(value, line)); return;
        default:
          throw err('النموذج (Me) لا يملك خاصية «' + prop + '» في هذه المحاكاة. ' +
            'الخصائص المتاحة: Text وBackColor وForeColor.', line);
      }
    }
    this.requireControl(name, line);
    try {
      switch (p) {
        case 'text': host.setText(name, formatVal(value)); return;
        case 'checked': host.setChecked(name, toBool(value, line)); return;
        case 'backcolor': host.setBackColor(name, toColor(value, line)); return;
        case 'forecolor': host.setForeColor(name, toColor(value, line)); return;
        case 'selectedindex':
          host.setSelectedIndex(name, Math.round(toNumber(value, line)));
          return;
        case 'selecteditem': host.setSelectedItem(name, formatVal(value)); return;
        case 'enabled': host.setEnabled(name, toBool(value, line)); return;
        case 'visible': host.setVisible(name, toBool(value, line)); return;
        case 'name':
          throw err('خاصية Name لا تتغير بالكود؛ غيّرها من خصائص الأداة في التصميم.', line);
        default:
          throw err('الخاصية «' + prop + '» غير مدعومة في هذه المحاكاة. ' +
            'الخصائص المتاحة: Text وChecked وBackColor وForeColor ' +
            'وSelectedIndex وSelectedItem وEnabled وVisible.', line);
      }
    } catch (e) {
      if (e instanceof HostException) throw err(e.message, line);
      throw e;
    }
  };
  Env.prototype.itemsAdd = function (name, value, line) {
    this.requireControl(name, line);
    if (++this.itemsAdded > MAX_ITEMS_ADDED) {
      throw err('أضفت عناصر كثيرة جدًا إلى القائمة وتوقف البرنامج. ' +
        'راجع الحلقة التي تضيف العناصر.', line);
    }
    try {
      this.host.itemsAdd(name, formatVal(value));
    } catch (e) {
      if (e instanceof HostException) throw err(e.message, line);
      throw e;
    }
  };
  Env.prototype.itemsClear = function (name, line) {
    this.requireControl(name, line);
    try {
      this.host.itemsClear(name);
    } catch (e) {
      if (e instanceof HostException) throw err(e.message, line);
      throw e;
    }
  };
  Env.prototype.itemsCount = function (name, line) {
    this.requireControl(name, line);
    try {
      return vNum(this.host.getItemsCount(name));
    } catch (e) {
      if (e instanceof HostException) throw err(e.message, line);
      throw e;
    }
  };
  Env.prototype.showMessage = function (message, title, line) {
    if (++this.messagesShown > MAX_MESSAGES) {
      throw err('عرض البرنامج رسائل كثيرة جدًا وتوقف. ' +
        'يبدو أن MessageBox.Show داخل حلقة لا تنتهي.', line);
    }
    this.host.showMessage(message, title);
  };
  /* قراءة هدف إسناد: متغير أو خاصية أداة أو Items.Count. */
  Env.prototype.readTarget = function (chain, line) {
    if (chain.length === 1) return this.getVar(chain[0], line);
    if (chain.length === 2) {
      if (chain[0].toLowerCase() === 'color') {
        throw err('لا يمكن الإسناد إلى لون مثل Color.' + chain[1] + '.', line);
      }
      return this.getProp(chain[0], chain[1], line);
    }
    if (chain.length === 3 && chain[1].toLowerCase() === 'items' &&
        chain[2].toLowerCase() === 'count') {
      return this.itemsCount(chain[0], line);
    }
    throw err('لا أفهم هذا الهدف: ' + chain.join('.') + '.', line);
  };
  Env.prototype.assignTarget = function (chain, value, line) {
    if (chain.length === 1) {
      this.setVar(chain[0], value, line);
      return;
    }
    if (chain.length === 2) {
      if (chain[0].toLowerCase() === 'color') {
        throw err('لا يمكن الإسناد إلى لون مثل Color.' + chain[1] + '.', line);
      }
      this.setProp(chain[0], chain[1], value, line);
      return;
    }
    if (chain.length === 3 && chain[1].toLowerCase() === 'items') {
      var m = chain[2].toLowerCase();
      if (m === 'count') {
        throw err('Items.Count للقراءة فقط (عدد العناصر)، ولا يمكن الإسناد إليها.', line);
      }
      if (m === 'add' || m === 'clear') {
        throw err('Items.' + chain[2] + ' أمر يُنفذ بأقواس، مثل: ' +
          chain[0] + '.Items.Add("عنصر")', line);
      }
    }
    throw err('لا أفهم هدف الإسناد: ' + chain.join('.') + '.', line);
  };

  /*
   * يشغّل كود حدث فيجوال بيسك مبسطًا.
   * code: كود الحدث (جسم الحدث فقط، أو مع سطر Private Sub ... End Sub)
   * host: بيئة الأدوات؛ إن كان null تُستخدم بيئة فارغة
   * يرجع { error: null عند النجاح، وإلا رسالة عربية مع رقم السطر }
   */
  function runVb(code, host) {
    if (code == null || String(code).trim() === '') {
      return { error: null }; // حدث بلا كود: لا شيء يحدث
    }
    var env = new Env(host || new BaseHost());
    try {
      var tokens = new Lexer(String(code)).tokenize();
      var program = new Parser(tokens).parseProgram();
      for (var i = 0; i < program.length; i++) {
        if (execStmt(program[i], env) === 'return') break;
      }
      return { error: null };
    } catch (e) {
      if (e instanceof ExitSignal) return { error: null }; // Me.Close()
      if (e instanceof InterpError) return { error: e.format() };
      if (e instanceof RangeError) {
        return { error: 'الكود معقد جدًا أو فيه تكرار لا ينتهي. بسّط الكود وحاول مرة أخرى.' };
      }
      return { error: 'حدث خطأ غير متوقع أثناء تشغيل الكود. راجع الكود وحاول مرة أخرى.' };
    }
  }

  /* جملة: { line, body(env) -> flow } */
  function stmt(line, body) { return { line: line, body: body }; }
  function execStmt(s, env) {
    env.tick(s.line);
    return s.body(env);
  }
  function execBlock(body, env) {
    for (var i = 0; i < body.length; i++) {
      var f = execStmt(body[i], env);
      if (f !== 'normal') return f;
    }
    return 'normal';
  }

  /* ================================================================
   * المحلل المعجمي (Lexer)
   * ================================================================ */
  /* نوع الرمز: 'IDENT' | 'NUMBER' | 'STRING' | 'SYM' | 'NEWLINE' | 'COLON' | 'EOF' */
  function Token(type, text, line) {
    this.type = type;
    this.text = text;
    this.line = line;
  }
  Token.prototype.lower = function () { return this.text.toLowerCase(); };
  Token.prototype.isSym = function (s) { return this.type === 'SYM' && this.text === s; };
  Token.prototype.isKw = function (w) { return this.type === 'IDENT' && this.lower() === w; };
  Token.prototype.describe = function () {
    if (this.type === 'EOF') return 'نهاية الكود';
    if (this.type === 'NEWLINE') return 'نهاية السطر';
    return '«' + this.text + '»';
  };

  var RE_LETTER = /[\p{L}_]/u;
  var RE_DIGIT = /\p{Nd}/u;
  var RE_LETTER_OR_DIGIT = /[\p{L}\p{Nd}_]/u;

  function Lexer(src) {
    this.src = src;
    this.pos = 0;
    this.line = 1;
  }
  Lexer.prototype.tokenize = function () {
    var src = this.src;
    var out = [];
    while (this.pos < src.length) {
      var c = src.charAt(this.pos);
      if (c === ' ' || c === '\t' || c === '\r' || c === '\f') { this.pos++; continue; }
      if (c === '\n') {
        out.push(new Token('NEWLINE', '\n', this.line));
        this.line++;
        this.pos++;
        continue;
      }
      if (c === "'") { // تعليق حتى نهاية السطر
        while (this.pos < src.length && src.charAt(this.pos) !== '\n') this.pos++;
        continue;
      }
      if (c === '_' && this.isLineContinuation()) {
        /* علامة استمرار السطر: نتجاوزها ونهاية السطر دون فاصل */
        while (this.pos < src.length && src.charAt(this.pos) !== '\n') this.pos++;
        if (this.pos < src.length) { this.pos++; this.line++; }
        continue;
      }
      var tokLine = this.line;
      if (RE_LETTER.test(c)) {
        var start = this.pos;
        while (this.pos < src.length && RE_LETTER_OR_DIGIT.test(src.charAt(this.pos))) this.pos++;
        out.push(new Token('IDENT', src.substring(start, this.pos), tokLine));
      } else if (RE_DIGIT.test(c) || (c === '.' && this.pos + 1 < src.length &&
          RE_DIGIT.test(src.charAt(this.pos + 1)))) {
        out.push(this.readNumber(tokLine));
      } else if (c === '"' || c === '“') {
        out.push(new Token('STRING', this.readString(tokLine), tokLine));
      } else if (c === ':' || c === ';') {
        /* النقطتان فاصل جمل في VB؛ والفاصلة المنقوطة نتسامح معها كفاصل */
        out.push(new Token('COLON', ':', tokLine));
        this.pos++;
      } else {
        out.push(this.readSymbol(tokLine));
      }
    }
    out.push(new Token('EOF', '', this.line));
    return out;
  };
  /* « _» في نهاية السطر تعني استمرار الجملة في السطر التالي. */
  Lexer.prototype.isLineContinuation = function () {
    var src = this.src;
    if (this.pos === 0) return false;
    var before = src.charAt(this.pos - 1);
    if (before !== ' ' && before !== '\t') return false;
    var i = this.pos + 1;
    while (i < src.length && (src.charAt(i) === ' ' || src.charAt(i) === '\t' ||
        src.charAt(i) === '\r')) i++;
    return i >= src.length || src.charAt(i) === '\n' || src.charAt(i) === "'";
  };
  Lexer.prototype.readNumber = function (tokLine) {
    var src = this.src;
    var start = this.pos;
    while (this.pos < src.length && RE_DIGIT.test(src.charAt(this.pos))) this.pos++;
    if (this.pos < src.length && src.charAt(this.pos) === '.' &&
        this.pos + 1 < src.length && RE_DIGIT.test(src.charAt(this.pos + 1))) {
      this.pos++;
      while (this.pos < src.length && RE_DIGIT.test(src.charAt(this.pos))) this.pos++;
    }
    if (this.pos < src.length && (src.charAt(this.pos) === 'e' || src.charAt(this.pos) === 'E')) {
      var save = this.pos;
      this.pos++;
      if (this.pos < src.length && (src.charAt(this.pos) === '+' || src.charAt(this.pos) === '-')) this.pos++;
      if (this.pos < src.length && RE_DIGIT.test(src.charAt(this.pos))) {
        while (this.pos < src.length && RE_DIGIT.test(src.charAt(this.pos))) this.pos++;
      } else {
        this.pos = save;
      }
    }
    var text = src.substring(start, this.pos);
    /* لاحقة نوع مثل 5L أو 2.5F: نتجاهلها */
    if (this.pos < src.length && 'lLfFdDsS'.indexOf(src.charAt(this.pos)) >= 0 &&
        (this.pos + 1 >= src.length ||
          !RE_LETTER_OR_DIGIT.test(src.charAt(this.pos + 1)))) {
      this.pos++;
    }
    return new Token('NUMBER', text, tokLine);
  };
  Lexer.prototype.readString = function (tokLine) {
    var src = this.src;
    var open = src.charAt(this.pos);
    var close = open === '“' ? '”' : '"';
    this.pos++;
    var sb = '';
    while (this.pos < src.length) {
      var c = src.charAt(this.pos);
      if (c === '\n') break;
      if (c === close) {
        /* "" داخل النص تعني علامة تنصيص واحدة */
        if (close === '"' && this.pos + 1 < src.length && src.charAt(this.pos + 1) === '"') {
          sb += '"';
          this.pos += 2;
          continue;
        }
        this.pos++;
        return sb;
      }
      sb += c;
      this.pos++;
    }
    throw err('النص غير مغلق. أضف علامة " في نهاية النص.', tokLine);
  };
  Lexer.prototype.readSymbol = function (tokLine) {
    var src = this.src;
    var multi = ['<=', '>=', '<>', '+=', '-=', '*=', '/=', '&='];
    for (var i = 0; i < multi.length; i++) {
      if (src.startsWith(multi[i], this.pos)) {
        this.pos += multi[i].length;
        return new Token('SYM', multi[i], tokLine);
      }
    }
    var c = src.charAt(this.pos);
    if ('=<>+-*/\\^&(),.'.indexOf(c) >= 0) {
      this.pos++;
      return new Token('SYM', c, tokLine);
    }
    throw err('رمز غير مفهوم: «' + c + '». راجع هذا الموضع في الكود.', tokLine);
  };

  /* ================================================================
   * المحلل النحوي (Parser) — الجمل
   * ================================================================ */
  function terminators() {
    var s = {};
    for (var i = 0; i < arguments.length; i++) s[arguments[i]] = true;
    return s;
  }

  function Parser(tokens) {
    this.tokens = tokens;
    this.idx = 0;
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
  Parser.prototype.peekKw = function (w) { return this.peek().isKw(w); };
  Parser.prototype.matchKw = function (w) {
    if (this.peekKw(w)) { this.next(); return true; }
    return false;
  };
  Parser.prototype.matchSym = function (s) {
    if (this.peek().isSym(s)) { this.next(); return true; }
    return false;
  };
  Parser.prototype.isSeparator = function (t) {
    return t.type === 'NEWLINE' || t.type === 'COLON';
  };
  Parser.prototype.skipSeparators = function () {
    while (this.isSeparator(this.peek())) this.next();
  };

  Parser.prototype.parseProgram = function () {
    var body = this.parseStatements(terminators(), false);
    this.skipSeparators();
    if (!this.atEof()) {
      throw err('لم أفهم هذا الجزء من الكود: ' + this.peek().describe() + '.', this.peek().line);
    }
    return body;
  };

  Parser.prototype.isTerminator = function (terms) {
    var t = this.peek();
    if (t.type !== 'IDENT' || !terms[t.lower()]) return false;
    if (t.isKw('end')) {
      var n = this.peekAt(1);
      return n.type === 'IDENT' && (n.isKw('if') || n.isKw('select') ||
        n.isKw('while') || n.isKw('sub') || n.isKw('class') || n.isKw('function'));
    }
    return true;
  };

  /*
   * يقرأ جملًا حتى كلمة إنهاء أو نهاية الكود.
   * stopAtNewline=true لجمل If في سطر واحد (النقطتان تفصلان ولا تنهيان).
   */
  Parser.prototype.parseStatements = function (terms, stopAtNewline) {
    var body = [];
    while (true) {
      if (stopAtNewline) {
        while (this.peek().type === 'COLON') this.next();
        if (this.peek().type === 'NEWLINE' || this.atEof()) break;
      } else {
        this.skipSeparators();
        if (this.atEof()) break;
      }
      if (this.isTerminator(terms)) break;
      body.push(this.parseStatement());
      var t = this.peek();
      if (!this.isSeparator(t) && t.type !== 'EOF' && !this.isTerminator(terms)) {
        throw err('لم أفهم بقية السطر عند ' + t.describe() +
          '. كل جملة في سطر، أو افصل بين الجمل بنقطتين (:).', t.line);
      }
    }
    return body;
  };

  Parser.prototype.skipLine = function () {
    while (!this.atEof() && this.peek().type !== 'NEWLINE') this.next();
  };

  Parser.prototype.parseStatement = function () {
    var t = this.peek();
    if (t.type === 'IDENT') {
      switch (t.lower()) {
        case 'if': return this.parseIf();
        case 'select': return this.parseSelect();
        case 'for': return this.parseFor();
        case 'do': return this.parseDo();
        case 'while': return this.parseWhile();
        case 'dim': case 'const': case 'static': return this.parseDim();
        case 'private': case 'public': {
          var n = this.peekAt(1);
          if (n.isKw('sub') || n.isKw('function') || n.isKw('class')) {
            this.skipLine();
            return stmt(t.line, function () { return 'normal'; });
          }
          return this.parseDim();
        }
        case 'sub': case 'function': case 'class':
        case 'imports': case 'option': case 'rem':
          this.skipLine();
          return stmt(t.line, function () { return 'normal'; });
        case 'end': {
          var n2 = this.peekAt(1);
          if (n2.isKw('sub') || n2.isKw('function')) {
            this.next(); this.next();
            return stmt(t.line, function () { return 'return'; });
          }
          if (n2.isKw('class')) {
            this.next(); this.next();
            return stmt(t.line, function () { return 'normal'; });
          }
          if (n2.isKw('if') || n2.isKw('select') || n2.isKw('while')) {
            throw err('«End ' + n2.text + '» بدون بداية مطابقة. ' +
              'تأكد أن كتلة ' + n2.text + ' مفتوحة قبلها.', t.line);
          }
          this.next(); // End وحدها: إيقاف البرنامج
          return stmt(t.line, function () { return 'return'; });
        }
        case 'exit': {
          this.next();
          var n3 = this.peek();
          if (n3.isKw('for') || n3.isKw('do') || n3.isKw('while') || n3.isKw('select')) {
            this.next();
            return stmt(t.line, function () { return 'break'; });
          }
          if (n3.isKw('sub') || n3.isKw('function')) {
            this.next();
            return stmt(t.line, function () { return 'return'; });
          }
          throw err('بعد Exit اكتب For أو Do أو While أو Sub، مثل: Exit For.', t.line);
        }
        case 'continue': {
          this.next();
          var n4 = this.peek();
          if (n4.isKw('for') || n4.isKw('do') || n4.isKw('while')) this.next();
          return stmt(t.line, function () { return 'continue'; });
        }
        case 'return': {
          this.next();
          var value = null;
          if (this.isExprStart(this.peek())) value = this.parseExpr();
          return stmt(t.line, function (env) {
            if (value !== null) value(env);
            return 'return';
          });
        }
        case 'else': case 'elseif':
          throw err('«' + t.text + '» بدون If قبلها. ' +
            'تأكد من ترتيب كتلة If وEnd If.', t.line);
        case 'case':
          throw err('«Case» لا تُستخدم إلا داخل Select Case.', t.line);
        case 'loop':
          throw err('«Loop» بدون Do قبلها. الحلقة تبدأ بـ Do وتنتهي بـ Loop.', t.line);
        case 'next':
          throw err('«Next» بدون For قبلها. الحلقة تبدأ بـ For وتنتهي بـ Next.', t.line);
        case 'then':
          throw err('«Then» تأتي بعد شرط If في نفس السطر.', t.line);
        default:
          break;
      }
    }
    return this.parseSimpleStatement();
  };

  Parser.prototype.isExprStart = function (t) {
    if (t.type === 'NUMBER' || t.type === 'STRING') return true;
    if (t.isSym('(') || t.isSym('-') || t.isSym('+')) return true;
    if (t.type === 'IDENT') {
      switch (t.lower()) {
        case 'else': case 'elseif': case 'end': case 'case': case 'loop':
        case 'next': case 'then': case 'to': case 'step':
          return false;
        default:
          return true;
      }
    }
    return false;
  };

  /* إسناد أو استدعاء أمر أو تعبير وحده. */
  Parser.prototype.parseSimpleStatement = function () {
    var start = this.peek();
    if (start.type !== 'IDENT') {
      /* تعبير يبدأ برقم أو قوس: نقرأه ونرميه (وسيظهر خطأ إن كان ناقصًا) */
      var e0 = this.parseExpr();
      return stmt(start.line, function (env) {
        e0(env);
        return 'normal';
      });
    }
    var save = this.idx;
    var chain = this.readChain();
    var after = this.peek();

    if (after.isSym('=')) {
      if (this.peekAt(1).isSym('=')) {
        throw err('يبدو أنك كتبت == كما في لغة C++. ' +
          'في فيجوال بيسك نستخدم = واحدة للإسناد والمقارنة.', start.line);
      }
      this.next();
      var rhs = this.parseExpr();
      return stmt(start.line, function (env) {
        env.assignTarget(chain, rhs(env), start.line);
        return 'normal';
      });
    }
    if (after.type === 'SYM' && (after.text === '+=' || after.text === '-=' ||
        after.text === '*=' || after.text === '/=' || after.text === '&=')) {
      var op = after.text;
      this.next();
      var rhs2 = this.parseExpr();
      return stmt(start.line, function (env) {
        var cur = env.readTarget(chain, start.line);
        var val = rhs2(env);
        var result;
        switch (op) {
          case '+=': result = binary('+', cur, val, start.line); break;
          case '-=': result = binary('-', cur, val, start.line); break;
          case '*=': result = binary('*', cur, val, start.line); break;
          case '/=': result = binary('/', cur, val, start.line); break;
          default: result = vStr(formatVal(cur) + formatVal(val)); break;
        }
        env.assignTarget(chain, result, start.line);
        return 'normal';
      });
    }
    if (after.isSym('(')) {
      this.idx = save;
      var e1 = this.parseExpr();
      return stmt(start.line, function (env) {
        e1(env);
        return 'normal';
      });
    }
    if (this.isSeparator(after) || after.type === 'EOF') {
      if (chain.length === 3 && chain[1].toLowerCase() === 'items' &&
          chain[2].toLowerCase() === 'clear') {
        return stmt(start.line, function (env) {
          env.itemsClear(chain[0], start.line);
          return 'normal';
        });
      }
      if (chain.length === 1 && chain[0].toLowerCase() === 'msgbox') {
        throw err('MsgBox تحتاج نصًا تعرضه، مثل: MsgBox("مرحبًا")', start.line);
      }
      throw err('جملة غير مكتملة: «' + chain.join('.') + '». ' +
        'هل تقصد إسناد قيمة بـ = أو تنفيذ أمر بأقواس؟', start.line);
    }
    if (this.isCallChain(chain) && this.isExprStart(after)) {
      /* استدعاء بدون أقواس: MsgBox "مرحبًا" أو ListBox1.Items.Add i */
      var arg = this.parseExpr();
      var self = this;
      return stmt(start.line, function (env) {
        self.callChain(chain, arg(env), start.line, env);
        return 'normal';
      });
    }
    this.idx = save;
    var e2 = this.parseExpr();
    return stmt(start.line, function (env) {
      e2(env);
      return 'normal';
    });
  };

  Parser.prototype.isCallChain = function (chain) {
    if (chain.length === 1) return chain[0].toLowerCase() === 'msgbox';
    if (chain.length === 2) {
      return chain[0].toLowerCase() === 'messagebox' &&
        chain[1].toLowerCase() === 'show';
    }
    if (chain.length === 3) {
      return chain[1].toLowerCase() === 'items' &&
        chain[2].toLowerCase() === 'add';
    }
    return false;
  };

  Parser.prototype.callChain = function (chain, arg, line, env) {
    if (chain.length === 3) {
      env.itemsAdd(chain[0], arg, line);
    } else {
      env.showMessage(formatVal(arg), null, line);
    }
  };

  /* يقرأ سلسلة أسماء مفصولة بنقاط: Label1.Text */
  Parser.prototype.readChain = function () {
    var chain = [this.next().text];
    while (this.peek().isSym('.') && this.peekAt(1).type === 'IDENT') {
      this.next(); // .
      chain.push(this.next().text);
    }
    return chain;
  };

  /* ---------- Dim / Const ---------- */
  Parser.prototype.parseDim = function () {
    var kw = this.next(); // Dim / Const / Static / Private / Public
    var isConst = kw.isKw('const');
    if (kw.isKw('private') || kw.isKw('public') || kw.isKw('static')) {
      this.matchKw('dim');
    }
    var decls = [];
    while (true) {
      var name = this.peek();
      if (name.type !== 'IDENT' || this.isReserved(name.lower())) {
        throw err('كنت أتوقع اسم متغير بعد ' + kw.text + '، لكن وجدت ' +
          name.describe() + '.', name.line);
      }
      this.next();
      var d = { name: name.text, type: 'any', hasType: false, init: null, line: name.line };
      if (this.peek().isSym('(')) {
        throw err('المصفوفات غير مدعومة في هذه المحاكاة التعليمية بعد.', this.peek().line);
      }
      if (this.matchKw('as')) {
        var typeTok = this.peek();
        if (typeTok.type !== 'IDENT') {
          throw err('كنت أتوقع نوع المتغير بعد As، مثل: As Integer.', typeTok.line);
        }
        this.next();
        d.type = this.parseVarType(typeTok);
        d.hasType = true;
        /* النوع يسري على الأسماء السابقة بلا نوع: Dim a, b As Integer */
        for (var i = 0; i < decls.length; i++) {
          if (!decls[i].hasType && decls[i].init === null) {
            decls[i].type = d.type;
            decls[i].hasType = true;
          }
        }
      }
      if (this.matchSym('=')) {
        d.init = this.parseExpr();
      }
      decls.push(d);
      if (!this.matchSym(',')) break;
    }
    if (isConst) {
      for (var j = 0; j < decls.length; j++) {
        if (decls[j].init === null) {
          throw err('الثابت Const يحتاج قيمة عند تعريفه، مثل: Const Pi = 3.14.', decls[j].line);
        }
      }
    }
    return stmt(kw.line, function (env) {
      for (var k = 0; k < decls.length; k++) {
        var init = decls[k].init !== null ? decls[k].init(env) : null;
        env.declare(decls[k].name, decls[k].type, isConst, init, decls[k].line);
      }
      return 'normal';
    });
  };

  Parser.prototype.parseVarType = function (t) {
    switch (t.lower()) {
      case 'integer': case 'long': case 'short': case 'byte':
        return 'int';
      case 'double': case 'single': case 'decimal':
        return 'double';
      case 'string': return 'string';
      case 'boolean': return 'bool';
      case 'object': case 'variant': return 'any';
      default:
        throw err('النوع «' + t.text + '» غير مدعوم هنا. الأنواع المتاحة: ' +
          'Integer وDouble وString وBoolean.', t.line);
    }
  };

  Parser.prototype.isReserved = function (w) {
    switch (w) {
      case 'if': case 'then': case 'else': case 'elseif': case 'end':
      case 'select': case 'case': case 'for': case 'to': case 'step':
      case 'next': case 'do': case 'loop': case 'while': case 'until':
      case 'dim': case 'as': case 'const': case 'and': case 'or':
      case 'not': case 'mod': case 'true': case 'false': case 'me':
        return true;
      default:
        return false;
    }
  };

  /* ---------- If ---------- */
  Parser.prototype.parseIf = function () {
    var kw = this.next(); // If
    var branches = []; // {cond|null لفرع Else, body}
    var cond = this.parseExpr();
    if (!this.matchKw('then')) {
      if (this.peek().type !== 'NEWLINE' && this.peek().type !== 'COLON') {
        throw err('يبدو أن Then ناقصة بعد شرط If. اكتب: If الشرط Then', this.peek().line);
      }
    }
    if (this.peek().type === 'NEWLINE' || this.peek().type === 'COLON' || this.atEof()) {
      /* كتلة If على أسطر متعددة */
      branches.push({
        cond: cond,
        body: this.parseStatements(terminators('elseif', 'else', 'end'), false)
      });
      while (this.peekKw('elseif')) {
        this.next();
        var b = { cond: this.parseExpr(), body: null };
        this.matchKw('then');
        b.body = this.parseStatements(terminators('elseif', 'else', 'end'), false);
        branches.push(b);
      }
      if (this.matchKw('else')) {
        var eb = { cond: null, body: null };
        if (this.peek().type === 'NEWLINE' || this.peek().type === 'COLON' || this.atEof()) {
          eb.body = this.parseStatements(terminators('end'), false);
        } else {
          eb.body = this.parseStatements(terminators(), true);
          this.skipSeparators();
        }
        branches.push(eb);
      }
      this.expectEnd('if', 'End If', kw.line);
    } else {
      /* If في سطر واحد: If الشرط Then جملة Else جملة */
      branches.push({
        cond: cond,
        body: this.parseStatements(terminators('else'), true)
      });
      if (this.matchKw('else')) {
        branches.push({
          cond: null,
          body: this.parseStatements(terminators(), true)
        });
      }
    }
    return stmt(kw.line, function (env) {
      for (var i = 0; i < branches.length; i++) {
        var br = branches[i];
        if (br.cond === null || toBool(br.cond(env), kw.line)) {
          return execBlock(br.body, env);
        }
      }
      return 'normal';
    });
  };

  Parser.prototype.expectEnd = function (what, label, startLine) {
    this.skipSeparators();
    if (this.peekKw('end') && this.peekAt(1).isKw(what)) {
      this.next();
      this.next();
      return;
    }
    throw err('يبدو أن ' + label + ' ناقصة لإغلاق الكتلة التي بدأت في السطر ' +
      startLine + '.', this.peek().line);
  };

  /* ---------- Select Case ---------- */
  Parser.prototype.parseSelect = function () {
    var kw = this.next(); // Select
    if (!this.matchKw('case')) {
      throw err('اكتب Select Case ثم القيمة، مثل: Select Case x', this.peek().line);
    }
    var value = this.parseExpr();
    var branches = []; // {tests|null لفرع Case Else, body}
    this.skipSeparators();
    while (this.peekKw('case')) {
      this.next();
      var branch = { tests: null, body: null };
      if (this.matchKw('else')) {
        branch.tests = null;
      } else {
        branch.tests = [];
        while (true) {
          /* test: {kind: 0 قيمة، 1 من..إلى، 2 مقارنة Is, a, b, op} */
          var test = { kind: 0, a: null, b: null, op: null };
          if (this.matchKw('is')) {
            var op = this.peek();
            if (op.type !== 'SYM' || !(op.text === '=' || op.text === '<>' ||
                op.text === '<' || op.text === '>' ||
                op.text === '<=' || op.text === '>=')) {
              throw err('بعد Case Is اكتب علامة مقارنة، مثل: Case Is >= 50', op.line);
            }
            this.next();
            test.kind = 2;
            test.op = op.text;
            test.a = this.parseExpr();
          } else if (this.peek().isSym('>') || this.peek().isSym('<') ||
              this.peek().isSym('>=') || this.peek().isSym('<=') ||
              this.peek().isSym('<>')) {
            var op2 = this.next();
            test.kind = 2;
            test.op = op2.text;
            test.a = this.parseExpr();
          } else {
            test.a = this.parseExpr();
            if (this.matchKw('to')) {
              test.kind = 1;
              test.b = this.parseExpr();
            } else {
              test.kind = 0;
            }
          }
          branch.tests.push(test);
          if (!this.matchSym(',')) break;
        }
      }
      branch.body = this.parseStatements(terminators('case', 'end'), false);
      branches.push(branch);
      this.skipSeparators();
    }
    if (branches.length === 0) {
      throw err('Select Case تحتاج حالة واحدة على الأقل تبدأ بـ Case.', kw.line);
    }
    this.expectEnd('select', 'End Select', kw.line);
    return stmt(kw.line, function (env) {
      var v = value(env);
      var chosen = null;
      var elseBranch = null;
      for (var i = 0; i < branches.length; i++) {
        var b = branches[i];
        if (b.tests === null) {
          elseBranch = b;
          continue;
        }
        var match = false;
        for (var j = 0; j < b.tests.length; j++) {
          var test = b.tests[j];
          if (test.kind === 0) {
            match = compare(v, test.a(env), '=', kw.line);
          } else if (test.kind === 1) {
            match = compare(v, test.a(env), '>=', kw.line) &&
              compare(v, test.b(env), '<=', kw.line);
          } else {
            match = compare(v, test.a(env), test.op, kw.line);
          }
          if (match) break;
        }
        if (match) { chosen = b; break; }
      }
      if (chosen === null) chosen = elseBranch;
      if (chosen === null) return 'normal';
      var f = execBlock(chosen.body, env);
      if (f === 'break') return 'normal'; // Exit Select
      return f;
    });
  };

  /* ---------- الحلقات ---------- */
  Parser.prototype.parseFor = function () {
    var kw = this.next(); // For
    var varTok = this.peek();
    if (varTok.type !== 'IDENT' || this.isReserved(varTok.lower())) {
      throw err('بعد For اكتب اسم متغير الحلقة، مثل: For i = 1 To 10', varTok.line);
    }
    this.next();
    var varName = varTok.text;
    if (!this.matchSym('=')) {
      throw err('يبدو أن = ناقصة في For. اكتب: For ' + varName + ' = 1 To 10',
        this.peek().line);
    }
    var start = this.parseExpr();
    if (!this.matchKw('to')) {
      throw err('يبدو أن To ناقصة في For. اكتب: For ' + varName + ' = 1 To 10',
        this.peek().line);
    }
    var end = this.parseExpr();
    var step = null;
    if (this.matchKw('step')) step = this.parseExpr();
    var body = this.parseStatements(terminators('next'), false);
    this.skipSeparators();
    if (!this.matchKw('next')) {
      throw err('يبدو أن Next ناقصة لإغلاق حلقة For التي بدأت في السطر ' +
        kw.line + '.', this.peek().line);
    }
    if (this.peek().type === 'IDENT' && !this.isReserved(this.peek().lower())) {
      this.next(); // اسم المتغير بعد Next (اختياري)
    }
    return stmt(kw.line, function (env) {
      var endVal = toNumber(end(env), kw.line);
      var stepVal = step !== null ? toNumber(step(env), kw.line) : 1;
      env.setVar(varName, start(env), kw.line);
      while (true) {
        env.tick(kw.line);
        var cur = toNumber(env.getVar(varName, kw.line), kw.line);
        if (stepVal >= 0 ? cur > endVal : cur < endVal) break;
        var flow = execBlock(body, env);
        if (flow === 'break') break;
        if (flow === 'return') return 'return';
        var after = toNumber(env.getVar(varName, kw.line), kw.line);
        env.setVar(varName, vNum(after + stepVal), kw.line);
      }
      return 'normal';
    });
  };

  Parser.prototype.parseDo = function () {
    var kw = this.next(); // Do
    var preCond = null;
    var preUntil = false;
    if (this.peekKw('while') || this.peekKw('until')) {
      preUntil = this.peekKw('until');
      this.next();
      preCond = this.parseExpr();
    }
    var body = this.parseStatements(terminators('loop'), false);
    this.skipSeparators();
    if (!this.matchKw('loop')) {
      throw err('يبدو أن Loop ناقصة لإغلاق حلقة Do التي بدأت في السطر ' +
        kw.line + '.', this.peek().line);
    }
    var postCond = null;
    var postUntil = false;
    if (this.peekKw('while') || this.peekKw('until')) {
      postUntil = this.peekKw('until');
      this.next();
      postCond = this.parseExpr();
    }
    return stmt(kw.line, function (env) {
      while (true) {
        env.tick(kw.line);
        if (preCond !== null) {
          var c = toBool(preCond(env), kw.line);
          if (preUntil ? c : !c) break;
        }
        var flow = execBlock(body, env);
        if (flow === 'break') break;
        if (flow === 'return') return 'return';
        if (postCond !== null) {
          var c2 = toBool(postCond(env), kw.line);
          if (postUntil ? c2 : !c2) break;
        }
      }
      return 'normal';
    });
  };

  Parser.prototype.parseWhile = function () {
    var kw = this.next(); // While
    var cond = this.parseExpr();
    var body = this.parseStatements(terminators('end'), false);
    this.expectEnd('while', 'End While', kw.line);
    return stmt(kw.line, function (env) {
      while (true) {
        env.tick(kw.line);
        if (!toBool(cond(env), kw.line)) break;
        var flow = execBlock(body, env);
        if (flow === 'break') break;
        if (flow === 'return') return 'return';
      }
      return 'normal';
    });
  };

  /* ================================================================
   * التعبيرات (بترتيب أولوية فيجوال بيسك)
   * كل تعبير دالة: function(env) -> Value
   * ================================================================ */
  Parser.prototype.parseExpr = function () { return this.parseOr(); };

  Parser.prototype.parseOr = function () {
    var left = this.parseAnd();
    while (this.peekKw('or') || this.peekKw('orelse') || this.peekKw('xor')) {
      var op = this.next();
      var right = this.parseAnd();
      left = (function (l, r, o) {
        var xor = o.isKw('xor');
        return function (env) {
          var a = toBool(l(env), o.line);
          if (!xor && a) return vBool(true);
          var b = toBool(r(env), o.line);
          return vBool(xor ? a !== b : b);
        };
      })(left, right, op);
    }
    return left;
  };

  Parser.prototype.parseAnd = function () {
    var left = this.parseNot();
    while (this.peekKw('and') || this.peekKw('andalso')) {
      var op = this.next();
      var right = this.parseNot();
      left = (function (l, r, o) {
        return function (env) {
          if (!toBool(l(env), o.line)) return vBool(false);
          return vBool(toBool(r(env), o.line));
        };
      })(left, right, op);
    }
    return left;
  };

  Parser.prototype.parseNot = function () {
    if (this.peekKw('not')) {
      var op = this.next();
      var operand = this.parseNot();
      return function (env) { return vBool(!toBool(operand(env), op.line)); };
    }
    return this.parseComparison();
  };

  Parser.prototype.parseComparison = function () {
    var left = this.parseConcat();
    while (this.peek().type === 'SYM' && (this.peek().text === '=' ||
        this.peek().text === '<>' || this.peek().text === '<' ||
        this.peek().text === '>' || this.peek().text === '<=' ||
        this.peek().text === '>=')) {
      var op = this.next();
      if (op.text === '=' && this.peek().isSym('=')) {
        throw err('يبدو أنك كتبت == كما في لغة C++. ' +
          'في فيجوال بيسك المقارنة بـ = واحدة.', op.line);
      }
      var right = this.parseConcat();
      left = (function (l, r, o) {
        return function (env) {
          return vBool(compare(l(env), r(env), o.text, o.line));
        };
      })(left, right, op);
    }
    return left;
  };

  Parser.prototype.parseConcat = function () {
    var left = this.parseAdd();
    while (this.peek().isSym('&')) {
      this.next();
      var right = this.parseAdd();
      left = (function (l, r) {
        return function (env) {
          return vStr(formatVal(l(env)) + formatVal(r(env)));
        };
      })(left, right);
    }
    return left;
  };

  Parser.prototype.parseAdd = function () {
    var left = this.parseMod();
    while (this.peek().isSym('+') || this.peek().isSym('-')) {
      var op = this.next();
      var right = this.parseMod();
      left = (function (l, r, o) {
        return function (env) { return binary(o.text, l(env), r(env), o.line); };
      })(left, right, op);
    }
    return left;
  };

  Parser.prototype.parseMod = function () {
    var left = this.parseIntDiv();
    while (this.peekKw('mod')) {
      var op = this.next();
      var right = this.parseIntDiv();
      left = (function (l, r, o) {
        return function (env) { return binary('mod', l(env), r(env), o.line); };
      })(left, right, op);
    }
    return left;
  };

  Parser.prototype.parseIntDiv = function () {
    var left = this.parseMul();
    while (this.peek().isSym('\\')) {
      var op = this.next();
      var right = this.parseMul();
      left = (function (l, r, o) {
        return function (env) { return binary('\\', l(env), r(env), o.line); };
      })(left, right, op);
    }
    return left;
  };

  Parser.prototype.parseMul = function () {
    var left = this.parseUnary();
    while (this.peek().isSym('*') || this.peek().isSym('/')) {
      var op = this.next();
      var right = this.parseUnary();
      left = (function (l, r, o) {
        return function (env) { return binary(o.text, l(env), r(env), o.line); };
      })(left, right, op);
    }
    return left;
  };

  Parser.prototype.parseUnary = function () {
    var t = this.peek();
    if (t.isSym('-') || t.isSym('+')) {
      this.next();
      var operand = this.parseUnary();
      return function (env) {
        var v = toNumber(operand(env), t.line);
        return vNum(t.text === '-' ? -v : v);
      };
    }
    return this.parsePower();
  };

  Parser.prototype.parsePower = function () {
    var left = this.parsePrimary();
    while (this.peek().isSym('^')) {
      var op = this.next();
      var neg = false;
      if (this.peek().isSym('-')) { this.next(); neg = true; }
      else if (this.peek().isSym('+')) { this.next(); }
      var right = this.parsePrimary();
      left = (function (l, r, o, ng) {
        return function (env) {
          var base = toNumber(l(env), o.line);
          var exp = toNumber(r(env), o.line);
          if (ng) exp = -exp;
          var result = Math.pow(base, exp);
          if (isNaN(result)) {
            throw err('عملية حسابية غير صحيحة في الأس (^). راجع الأعداد.', o.line);
          }
          if (!isFinite(result)) throw err('الناتج كبير جدًا.', o.line);
          return vNum(result);
        };
      })(left, right, op, neg);
    }
    return left;
  };

  Parser.prototype.parsePrimary = function () {
    var t = this.peek();
    if (t.type === 'NUMBER') {
      this.next();
      var v = parseDoubleStrict(t.text);
      if (v === null) throw err('العدد «' + t.text + '» غير صحيح.', t.line);
      return function () { return vNum(v); };
    }
    if (t.type === 'STRING') {
      this.next();
      var s = t.text;
      return function () { return vStr(s); };
    }
    if (t.isSym('(')) {
      this.next();
      var inner = this.parseExpr();
      if (!this.matchSym(')')) {
        throw err('يبدو أن القوس ) ناقص لإغلاق القوس (. ', this.peek().line);
      }
      if (this.peek().isSym('.')) {
        throw err('الخصائص بعد الأقواس غير مدعومة في هذه المحاكاة.', this.peek().line);
      }
      return inner;
    }
    if (t.type === 'IDENT') {
      return this.parseIdentExpr();
    }
    if (t.isSym('=')) {
      throw err('يبدو أنك كتبت == كما في لغة C++. ' +
        'في فيجوال بيسك نستخدم = واحدة.', t.line);
    }
    throw err('كنت أتوقع قيمة أو متغيرًا، لكن وجدت ' + t.describe() + '.', t.line);
  };

  Parser.prototype.parseIdentExpr = function () {
    var start = this.peek();
    var chain = this.readChain();
    var first = chain[0].toLowerCase();

    if (chain.length === 1 && (first === 'true' || first === 'false')) {
      var bv = first === 'true';
      return function () { return vBool(bv); };
    }
    if (chain.length === 1 && first === 'nothing') {
      return function () { return vEmpty(); };
    }

    if (this.peek().isSym('(')) {
      this.next();
      var args = [];
      if (!this.peek().isSym(')')) {
        args.push(this.parseExpr());
        while (this.matchSym(',')) args.push(this.parseExpr());
      }
      if (!this.matchSym(')')) {
        throw err('يبدو أن القوس ) ناقص بعد معاملات ' + chain.join('.') + '.',
          this.peek().line);
      }
      return this.callExpr(chain, args, start.line);
    }

    if (chain.length === 1) {
      var constant = vbConstant(first);
      if (constant !== null) return function () { return constant; };
      var name = chain[0];
      return function (env) { return env.getVar(name, start.line); };
    }
    if (chain.length === 2) {
      var a = chain[0];
      var b = chain[1];
      if (a.toLowerCase() === 'color') {
        var argb = COLORS[b.toLowerCase()];
        if (argb === undefined) {
          throw err('اللون «Color.' + b + '» غير معروف. ألوان متاحة: ' +
            'Color.Blue وColor.Green وColor.Red وColor.Yellow ' +
            'وColor.White وColor.Black وغيرها.', start.line);
        }
        return function () { return vColor(argb, b); };
      }
      var bl = b.toLowerCase();
      if (bl === 'clear' && a.toLowerCase() !== 'me') {
        /* TextBox1.Clear بدون أقواس */
        return function (env) {
          env.setProp(a, 'text', vStr(''), start.line);
          return vEmpty();
        };
      }
      if (bl === 'focus') {
        return function () { return vEmpty(); };
      }
      return function (env) { return env.getProp(a, b, start.line); };
    }
    if (chain.length === 3 && chain[1].toLowerCase() === 'items') {
      var m = chain[2].toLowerCase();
      if (m === 'count') {
        return function (env) { return env.itemsCount(chain[0], start.line); };
      }
      if (m === 'add' || m === 'clear') {
        throw err('Items.' + chain[2] + ' تحتاج أقواسًا، مثل: ' +
          chain[0] + '.Items.' + chain[2] +
          (m === 'add' ? '("عنصر")' : '()'), start.line);
      }
      throw err('الأمر Items.' + chain[2] + ' غير مدعوم في هذه المحاكاة. ' +
        'المتاح: Items.Add وItems.Clear وItems.Count.', start.line);
    }
    throw err('لا أفهم هذا التعبير: ' + chain.join('.') + '.', start.line);
  };

  /* استدعاء بأقواس: دالة جاهزة أو أمر أداة. */
  Parser.prototype.callExpr = function (chain, args, line) {
    if (chain.length === 1) {
      return this.builtinCall(chain[0], args, line);
    }
    if (chain.length === 2) {
      var a = chain[0];
      var b = chain[1].toLowerCase();
      if (a.toLowerCase() === 'messagebox' && b === 'show') {
        this.requireArgs(chain, args, 1, 3, line);
        return function (env) {
          var msg = formatVal(args[0](env));
          var title = args.length > 1 ? formatVal(args[1](env)) : null;
          env.showMessage(msg, title, line);
          return vNum(1);
        };
      }
      if (a.toLowerCase() === 'color' && b === 'fromargb') {
        this.requireArgs(chain, args, 3, 4, line);
        return function (env) {
          var v = [];
          for (var i = 0; i < args.length; i++) {
            v.push(clamp255(Math.round(toNumber(args[i](env), line))));
          }
          var argb = args.length === 3
            ? (0xFF000000 | (v[0] << 16) | (v[1] << 8) | v[2])
            : ((v[0] << 24) | (v[1] << 16) | (v[2] << 8) | v[3]);
          return vColor(argb, null);
        };
      }
      if (a.toLowerCase() === 'me' && b === 'close') {
        return function (env) {
          env.host.onFormClose();
          throw new ExitSignal();
        };
      }
      if (b === 'clear' && a.toLowerCase() !== 'me') {
        return function (env) {
          env.setProp(a, 'text', vStr(''), line);
          return vEmpty();
        };
      }
      if (b === 'focus') {
        return function () { return vEmpty(); };
      }
      throw err('الأمر «' + chain.join('.') + '» غير مدعوم في هذه المحاكاة. ' +
        'الأوامر المتاحة: MessageBox.Show وItems.Add وItems.Clear.', line);
    }
    if (chain.length === 3 && chain[1].toLowerCase() === 'items') {
      var name = chain[0];
      var m = chain[2].toLowerCase();
      if (m === 'add') {
        this.requireArgs(chain, args, 1, 1, line);
        return function (env) {
          env.itemsAdd(name, args[0](env), line);
          return vEmpty();
        };
      }
      if (m === 'clear') {
        this.requireArgs(chain, args, 0, 0, line);
        return function (env) {
          env.itemsClear(name, line);
          return vEmpty();
        };
      }
      throw err('الأمر Items.' + chain[2] + ' غير مدعوم في هذه المحاكاة. ' +
        'المتاح: Items.Add وItems.Clear وItems.Count.', line);
    }
    throw err('لا أفهم هذا الاستدعاء: ' + chain.join('.') + '.', line);
  };

  function clamp255(v) { return Math.max(0, Math.min(255, v)); }

  Parser.prototype.requireArgs = function (chain, args, min, max, line) {
    if (args.length < min || args.length > max) {
      throw err('الأمر ' + chain.join('.') + ' يحتاج ' +
        (min === max ? min : min + ' إلى ' + max) +
        ' من المعاملات، لكن وجدت ' + args.length + '.', line);
    }
  };

  Parser.prototype.builtinCall = function (name, args, line) {
    var f = name.toLowerCase();
    var self = this;
    switch (f) {
      case 'iif': case 'if': {
        /* IIf(الشرط, قيمة عند التحقق, قيمة عند عدم التحقق) — الترتيب مهم! */
        if (args.length !== 3) {
          throw err('IIf تحتاج ثلاثة معاملات: IIf(الشرط, قيمة إذا تحقق, قيمة إذا لم يتحقق). ' +
            'مثال: IIf(degree >= 50, "ناجح", "راسب")', line);
        }
        return function (env) {
          return toBool(args[0](env), line) ? args[1](env) : args[2](env);
        };
      }
      case 'msgbox': {
        if (args.length === 0 || args.length > 3) {
          throw err('MsgBox تحتاج نصًا تعرضه، مثل: MsgBox("مرحبًا")', line);
        }
        return function (env) {
          var msg = formatVal(args[0](env));
          var title = args.length > 2 ? formatVal(args[2](env)) : null;
          env.showMessage(msg, title, line);
          return vNum(1);
        };
      }
      case 'inputbox':
        throw err('InputBox غير مدعومة في هذه المحاكاة. ' +
          'استخدم مربع نص TextBox ليدخل الطالب القيمة ثم اقرأها بـ Val.', line);
      case 'val': case 'str': case 'cstr': case 'len': case 'trim':
      case 'ucase': case 'lcase': case 'int': case 'fix': case 'abs':
      case 'sqr': case 'chr': case 'asc': case 'isnumeric':
      case 'cint': case 'cdbl': case 'cbool': case 'round':
      case 'left': case 'right': case 'mid': case 'rnd':
        return function (env) { return self.evalBuiltin(f, name, args, env, line); };
      default:
        throw err('الدالة «' + name + '» غير معروفة في هذه المحاكاة. ' +
          'دوال متاحة: Val وStr وLen وIIf وMsgBox وInt وRound وAbs. ' +
          '(المصفوفات والدوال المعرفة من المستخدم غير مدعومة بعد.)', line);
    }
  };

  Parser.prototype.evalBuiltin = function (f, name, args, env, line) {
    switch (f) {
      case 'rnd':
        return vNum(Math.random());
      case 'val': {
        this.needArgs(name, args, 1, 1, line);
        return vNum(valOf(formatVal(args[0](env))));
      }
      case 'str': case 'cstr': {
        this.needArgs(name, args, 1, 1, line);
        return vStr(formatVal(args[0](env)));
      }
      case 'len': {
        this.needArgs(name, args, 1, 1, line);
        return vNum(formatVal(args[0](env)).length);
      }
      case 'trim': {
        this.needArgs(name, args, 1, 1, line);
        return vStr(formatVal(args[0](env)).trim());
      }
      case 'ucase': {
        this.needArgs(name, args, 1, 1, line);
        return vStr(formatVal(args[0](env)).toUpperCase());
      }
      case 'lcase': {
        this.needArgs(name, args, 1, 1, line);
        return vStr(formatVal(args[0](env)).toLowerCase());
      }
      case 'int': {
        this.needArgs(name, args, 1, 1, line);
        return vNum(Math.floor(toNumber(args[0](env), line)));
      }
      case 'fix': {
        this.needArgs(name, args, 1, 1, line);
        var fv = toNumber(args[0](env), line);
        return vNum(fv < 0 ? Math.ceil(fv) : Math.floor(fv));
      }
      case 'abs': {
        this.needArgs(name, args, 1, 1, line);
        return vNum(Math.abs(toNumber(args[0](env), line)));
      }
      case 'sqr': {
        this.needArgs(name, args, 1, 1, line);
        var sv = toNumber(args[0](env), line);
        if (sv < 0) throw err('لا يوجد جذر تربيعي لعدد سالب.', line);
        return vNum(Math.sqrt(sv));
      }
      case 'chr': {
        this.needArgs(name, args, 1, 1, line);
        var code = Math.round(toNumber(args[0](env), line));
        if (code < 0 || code > 65535) {
          throw err('رمز الحرف في Chr يجب أن يكون بين 0 و65535.', line);
        }
        return vStr(String.fromCharCode(code));
      }
      case 'asc': {
        this.needArgs(name, args, 1, 1, line);
        var as = formatVal(args[0](env));
        return vNum(as === '' ? 0 : as.charCodeAt(0));
      }
      case 'isnumeric': {
        this.needArgs(name, args, 1, 1, line);
        var nv = args[0](env);
        if (nv.kind === 'number') return vBool(true);
        return vBool(parseDoubleStrict(formatVal(nv).trim()) !== null);
      }
      case 'cint': {
        this.needArgs(name, args, 1, 1, line);
        return vNum(Math.round(toNumber(args[0](env), line)));
      }
      case 'cdbl': {
        this.needArgs(name, args, 1, 1, line);
        return vNum(toNumber(args[0](env), line));
      }
      case 'cbool': {
        this.needArgs(name, args, 1, 1, line);
        return vBool(toBool(args[0](env), line));
      }
      case 'round': {
        this.needArgs(name, args, 1, 2, line);
        var rv = toNumber(args[0](env), line);
        var digits = args.length > 1
          ? Math.round(toNumber(args[1](env), line)) : 0;
        var factor = Math.pow(10, digits);
        return vNum(Math.round(rv * factor) / factor);
      }
      case 'left': {
        this.needArgs(name, args, 2, 2, line);
        var ls = formatVal(args[0](env));
        var ln = Math.round(toNumber(args[1](env), line));
        if (ln < 0) throw err('عدد الحروف في Left لا يكون سالبًا.', line);
        return vStr(ls.substring(0, Math.min(ln, ls.length)));
      }
      case 'right': {
        this.needArgs(name, args, 2, 2, line);
        var rs = formatVal(args[0](env));
        var rn = Math.round(toNumber(args[1](env), line));
        if (rn < 0) throw err('عدد الحروف في Right لا يكون سالبًا.', line);
        return vStr(rs.substring(Math.max(0, rs.length - rn)));
      }
      case 'mid': {
        this.needArgs(name, args, 2, 3, line);
        var ms = formatVal(args[0](env));
        var start = Math.round(toNumber(args[1](env), line));
        if (start < 1) throw err('موضع البداية في Mid يبدأ من 1.', line);
        var from = Math.min(start - 1, ms.length);
        if (args.length > 2) {
          var mn = Math.round(toNumber(args[2](env), line));
          if (mn < 0) throw err('عدد الحروف في Mid لا يكون سالبًا.', line);
          return vStr(ms.substring(from, Math.min(ms.length, from + mn)));
        }
        return vStr(ms.substring(from));
      }
      default:
        throw err('الدالة «' + name + '» غير معروفة.', line);
    }
  };

  Parser.prototype.needArgs = function (name, args, min, max, line) {
    if (args.length < min || args.length > max) {
      throw err('الدالة ' + name + ' تحتاج ' +
        (min === max ? min : min + ' إلى ' + max) +
        ' من المعاملات، لكن وجدت ' + args.length + '.', line);
    }
  };

  /* Val: يقرأ العدد من بداية النص، ويعطي 0 إن لم يجد عددًا (كما في VB). */
  function valOf(s) {
    if (s == null) return 0;
    var t = String(s).trim();
    if (t.length > 2 && (t.startsWith('&H') || t.startsWith('&h'))) {
      var hi = 2;
      while (hi < t.length && isHex(t.charAt(hi))) hi++;
      if (hi === 2) return 0;
      var hv = parseInt(t.substring(2, hi), 16);
      return isNaN(hv) ? 0 : hv;
    }
    var i = 0;
    if (i < t.length && (t.charAt(i) === '+' || t.charAt(i) === '-')) i++;
    var digits = false;
    while (i < t.length && t.charAt(i) >= '0' && t.charAt(i) <= '9') { i++; digits = true; }
    if (i < t.length && t.charAt(i) === '.') {
      i++;
      while (i < t.length && t.charAt(i) >= '0' && t.charAt(i) <= '9') { i++; digits = true; }
    }
    if (!digits) return 0;
    if (i < t.length && (t.charAt(i) === 'e' || t.charAt(i) === 'E')) {
      var save = i;
      i++;
      if (i < t.length && (t.charAt(i) === '+' || t.charAt(i) === '-')) i++;
      if (i < t.length && t.charAt(i) >= '0' && t.charAt(i) <= '9') {
        while (i < t.length && t.charAt(i) >= '0' && t.charAt(i) <= '9') i++;
      } else {
        i = save;
      }
    }
    var v = parseFloat(t.substring(0, i));
    return isNaN(v) ? 0 : v;
  }
  function isHex(c) {
    return (c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F');
  }

  /* ================================================================
   * العمليات الحسابية والمقارنات
   * ================================================================ */
  function binary(op, a, b, line) {
    if (op === '+' && a.kind === 'string' && b.kind === 'string') {
      /* + بين نصين تدمجهما في VB، لكن & هي الطريقة المفضلة للدمج */
      return vStr(a.str + b.str);
    }
    var x, y;
    try {
      x = toNumber(a, line);
      y = toNumber(b, line);
    } catch (e) {
      if ((op === '+' || op === '-') &&
          (a.kind === 'string' || b.kind === 'string')) {
        throw err('لا يمكن جمع نص مع عدد بـ ' + op +
          '. لدمج النصوص استخدم &، ولتحويل النص إلى عدد استخدم Val.', line);
      }
      throw e;
    }
    var result;
    switch (op) {
      case '+': result = x + y; break;
      case '-': result = x - y; break;
      case '*': result = x * y; break;
      case '/':
        if (y === 0) throw err('القسمة على صفر غير ممكنة. تأكد أن المقسوم عليه لا يساوي صفرًا.', line);
        result = x / y;
        break;
      case '\\':
        if (Math.round(y) === 0) {
          throw err('القسمة على صفر غير ممكنة. تأكد أن المقسوم عليه لا يساوي صفرًا.', line);
        }
        result = Math.trunc(Math.round(x) / Math.round(y));
        break;
      case 'mod':
        if (y === 0) throw err('باقي القسمة (Mod) على صفر غير ممكن.', line);
        result = x % y;
        break;
      default:
        throw err('عملية غير معروفة: ' + op, line);
    }
    if (isNaN(result)) throw err('عملية حسابية غير صحيحة. راجع الأعداد.', line);
    if (!isFinite(result)) throw err('الناتج كبير جدًا.', line);
    return vNum(result);
  }

  function cmpIgnoreCase(a, b) {
    var la = a.toLowerCase();
    var lb = b.toLowerCase();
    if (la < lb) return -1;
    if (la > lb) return 1;
    return 0;
  }

  function compare(a, b, op, line) {
    var cmp;
    if (a.kind === 'color' || b.kind === 'color') {
      var ca = toColor(a, line);
      var cb = toColor(b, line);
      cmp = ca < cb ? -1 : (ca > cb ? 1 : 0);
    } else if (a.kind === 'string' && b.kind === 'string') {
      cmp = cmpIgnoreCase(a.str, b.str);
    } else if (a.kind === 'empty' && b.kind === 'string') {
      cmp = cmpIgnoreCase('', b.str);
    } else if (b.kind === 'empty' && a.kind === 'string') {
      cmp = cmpIgnoreCase(a.str, '');
    } else {
      var x = toNumber(a, line);
      var y = toNumber(b, line);
      cmp = x < y ? -1 : (x > y ? 1 : 0);
    }
    switch (op) {
      case '=': return cmp === 0;
      case '<>': return cmp !== 0;
      case '<': return cmp < 0;
      case '>': return cmp > 0;
      case '<=': return cmp <= 0;
      case '>=': return cmp >= 0;
      default: throw err('علامة مقارنة غير معروفة: ' + op, line);
    }
  }

  /* ================================================================
   * ثانيًا: الواجهة (نقل عن VbDesignerActivity.java)
   * ثلاث حالات في شاشة واحدة: «التصميم» و«الكود» و«تشغيل».
   * حدود المحاكاة كما في الأصل: لا سحب وإفلات (الأدوات مرتبة عموديًا
   * بترتيب إضافتها مع أزرار ↑ ↓)، ولا قاعدة بيانات Access ولا ربط بيانات.
   * ================================================================ */

  var CSS = `
.vb-root{direction:rtl;text-align:right;background:#F2F5F9;color:#16283F;
  font-family:"Segoe UI",Tahoma,Arial,sans-serif;padding:12px;border-radius:16px;
  box-sizing:border-box;line-height:1.5}
.vb-root *,.vb-modal-overlay *{box-sizing:border-box}
.vb-root button{font-family:inherit;cursor:pointer}
.vb-root button:focus-visible,.vb-root input:focus-visible,
.vb-root textarea:focus-visible,.vb-modal-overlay button:focus-visible{
  outline:3px solid #F28C28;outline-offset:1px}
.vb-header{background:#0B1F3A;border-radius:14px;padding:14px 16px;margin-bottom:10px}
.vb-header h2{margin:0;color:#fff;font-size:20px}
.vb-header p{margin:2px 0 0;color:#B9CBE0;font-size:13px}
.vb-tabs{display:flex;gap:8px;margin-bottom:10px}
.vb-tab{flex:1;border:none;border-radius:14px;padding:11px 10px;background:#12294D;
  color:#fff;font-size:16px;font-weight:700}
.vb-tab.vb-active{background:#0E7C86}
.vb-row{display:flex;gap:8px}
.vb-btn{border:none;border-radius:12px;padding:11px 14px;color:#fff;font-size:15px;
  font-weight:700;text-align:center}
.vb-btn-teal{background:#0E7C86}.vb-btn-orange{background:#F28C28}
.vb-btn-navy{background:#12294D}.vb-btn-red{background:#D64545}
.vb-btn-green{background:#1E9E5A}
.vb-flex1{flex:1}
.vb-tools-title{color:#5B6B7F;font-weight:700;font-size:14px;margin:14px 0 6px}
.vb-tools{display:flex;flex-wrap:wrap;gap:8px}
.vb-tool{flex:1 1 21%;min-width:78px;border:none;border-radius:12px;background:#12294D;
  color:#fff;padding:9px 6px;font-size:13px;font-weight:700;line-height:1.35}
.vb-tool small{display:block;font-family:ui-monospace,Consolas,monospace;
  font-weight:400;color:#B9CBE0;direction:ltr}
.vb-card{background:#fff;border:1px solid #C7D3E0;border-radius:14px;overflow:hidden;
  box-shadow:0 2px 6px rgba(11,31,58,.10);margin-top:6px}
.vb-form-titlebar{display:flex;align-items:center;gap:8px;background:#0B1F3A;
  color:#fff;padding:10px 12px;cursor:pointer}
.vb-form-titlebar.vb-selected{background:#0E7C86}
.vb-form-title{flex:1;font-size:16px;font-weight:700;overflow:hidden;
  text-overflow:ellipsis;white-space:nowrap}
.vb-form-tag{font-family:ui-monospace,Consolas,monospace;font-size:11px;
  color:#B9CBE0;direction:ltr}
.vb-form-close{border:none;background:transparent;color:#B9CBE0;font-size:15px;
  font-weight:700;padding:2px 8px}
.vb-form-body{padding:10px;min-height:130px;background:#fff}
.vb-form-empty{color:#5B6B7F;text-align:center;padding:24px 8px;font-size:14px}
.vb-pv-row{display:flex;align-items:center;gap:8px;border:1px solid #C7D3E0;
  border-radius:10px;padding:8px;margin-bottom:8px;cursor:pointer;background:transparent}
.vb-pv-row.vb-selected{background:#FDEBD7;border:2px solid #F28C28;padding:7px}
.vb-pv-widget{flex:1;min-width:0;overflow-wrap:anywhere}
.vb-pv-tag{font-family:ui-monospace,Consolas,monospace;font-size:11px;
  color:#5B6B7F;direction:ltr}
.vb-pv-btn{text-align:center;font-weight:700;border:1px solid #B9C6D8;
  border-radius:8px;padding:11px 10px;background:#E8EDF3}
.vb-pv-textbox{border:1px solid #B9C6D8;border-radius:8px;padding:10px;background:#fff}
.vb-pv-combo{display:flex;align-items:center;gap:8px;border:1px solid #B9C6D8;
  border-radius:8px;padding:10px;background:#fff}
.vb-pv-combo .vb-pv-shown{flex:1;min-width:0;overflow-wrap:anywhere}
.vb-pv-arrow{color:#5B6B7F;font-weight:700}
.vb-pv-list{border:1px solid #B9C6D8;border-radius:8px;padding:8px 10px;
  background:#fff;min-height:64px}
.vb-pv-list div{padding:3px 0}
.vb-actions{display:flex;gap:8px;margin-top:12px}
.vb-props{background:#fff;border-radius:14px;padding:12px 14px 14px;margin-top:12px;
  box-shadow:0 2px 6px rgba(11,31,58,.10)}
.vb-props h3{margin:0;font-size:17px}
.vb-field-label{color:#5B6B7F;font-weight:700;font-size:14px;margin:12px 0 5px}
.vb-input{width:100%;border:1px solid #C7D3E0;border-radius:10px;background:#F2F5F9;
  padding:10px 12px;font-size:15px;font-family:inherit;color:#16283F}
.vb-input-ltr{direction:ltr;text-align:left;font-family:ui-monospace,Consolas,monospace}
textarea.vb-input{resize:vertical;min-height:76px;line-height:1.6}
.vb-palette{display:flex;gap:8px;overflow-x:auto;padding-bottom:4px}
.vb-swatch{flex:0 0 auto;width:40px;height:40px;border-radius:10px;
  border:1px solid #C7D3E0;padding:0}
.vb-swatch.vb-active{border:3px solid #F28C28}
.vb-swatch-default{width:auto;padding:9px 12px;height:40px;font-size:13px;
  font-weight:700;background:#F2F5F9;color:#16283F}
.vb-swatch-default.vb-active{background:#0E7C86;color:#fff;border:2px solid #F28C28}
.vb-fontrow{display:flex;gap:6px}
.vb-fontchip{flex:1;border:1px solid #C7D3E0;border-radius:10px;background:#F2F5F9;
  color:#16283F;padding:9px 6px;font-size:14px;font-weight:700}
.vb-fontchip.vb-active{background:#0E7C86;color:#fff;border:2px solid #F28C28;padding:8px 5px}
.vb-hint{color:#5B6B7F;font-size:13px;margin-top:10px;line-height:1.7;white-space:pre-wrap}
.vb-note{color:#5B6B7F;font-size:12px;margin-top:12px;line-height:1.7}
.vb-code-title{color:#5B6B7F;font-weight:700;font-size:14px;margin:0 0 6px}
.vb-selector{display:flex;gap:8px;overflow-x:auto;padding-bottom:4px;direction:ltr}
.vb-sel-chip{flex:0 0 auto;border:none;border-radius:12px;background:#12294D;color:#fff;
  padding:9px 14px;font-size:14px;font-weight:700;
  font-family:ui-monospace,Consolas,monospace}
.vb-sel-chip.vb-active{background:#0E7C86}
.vb-signature{direction:ltr;text-align:left;color:#5B6B7F;font-size:12px;
  font-family:ui-monospace,Consolas,monospace;margin:8px 0 2px;overflow-wrap:anywhere}
.vb-editor{width:100%;min-height:300px;direction:ltr;text-align:left;
  font-family:ui-monospace,Consolas,monospace;font-size:15px;line-height:1.55;
  color:#16283F;background:#fff;border:1px solid #C7D3E0;border-radius:12px;
  padding:12px;resize:vertical;white-space:pre;overflow:auto}
.vb-cmdbar{background:#0B1F3A;border-radius:14px;padding:8px;margin-top:10px}
.vb-cmdbar-hint{color:#B9CBE0;font-size:12px;padding:0 4px 6px}
.vb-cmds{display:flex;flex-wrap:wrap;gap:6px;direction:ltr}
.vb-cmd{border:none;border-radius:10px;background:#12294D;color:#fff;padding:8px 12px;
  font-size:14px;font-family:ui-monospace,Consolas,monospace}
.vb-cmd:active{background:#0E7C86}
.vb-run-body{padding:12px;min-height:220px;background:#fff}
.vb-run-widget{margin-bottom:10px;width:100%}
.vb-run-btn{border:1px solid #B9C6D8;border-radius:10px;background:#E8EDF3;
  color:#16283F;padding:12px;font-weight:700;font-family:inherit;cursor:pointer;
  overflow-wrap:anywhere}
.vb-run-input{border:1px solid #B9C6D8;border-radius:10px;background:#fff;
  padding:11px 12px;font-family:inherit;color:#16283F}
.vb-run-label{overflow-wrap:anywhere;cursor:pointer}
.vb-run-check{display:flex;align-items:center;gap:8px;padding:6px;cursor:pointer;
  border-radius:8px;overflow-wrap:anywhere}
.vb-run-check input{width:19px;height:19px;accent-color:#0E7C86;flex:0 0 auto;margin:0}
.vb-run-combo{display:flex;align-items:stretch;border:1px solid #B9C6D8;
  border-radius:10px;background:#fff;overflow:hidden}
.vb-run-combo input{flex:1;min-width:0;border:none;background:transparent;
  padding:11px 12px;font-family:inherit;color:#16283F}
.vb-run-combo button{border:none;background:transparent;color:#5B6B7F;
  font-size:20px;font-weight:700;padding:8px 14px}
.vb-run-list{border:1px solid #B9C6D8;border-radius:10px;background:#fff;
  height:180px;overflow-y:auto;padding:6px}
.vb-run-item{padding:8px 10px;border-radius:8px;cursor:pointer;overflow-wrap:anywhere}
.vb-run-item.vb-selected{background:#0E7C86;color:#fff}
.vb-disabled{opacity:.45;pointer-events:none}
.vb-toast{position:fixed;bottom:24px;left:50%;transform:translateX(-50%) translateY(16px);
  background:#0B1F3A;color:#fff;padding:10px 18px;border-radius:999px;font-size:14px;
  z-index:10000;opacity:0;pointer-events:none;transition:opacity .25s,transform .25s;
  max-width:92vw;text-align:center;box-shadow:0 4px 16px rgba(11,31,58,.35);
  font-family:"Segoe UI",Tahoma,Arial,sans-serif}
.vb-toast.vb-show{opacity:1;transform:translateX(-50%) translateY(0)}
.vb-modal-overlay{position:fixed;inset:0;background:rgba(11,31,58,.55);z-index:9999;
  display:flex;align-items:center;justify-content:center;padding:16px;direction:rtl;
  font-family:"Segoe UI",Tahoma,Arial,sans-serif;color:#16283F}
.vb-modal{background:#fff;border-radius:16px;max-width:440px;width:100%;
  padding:18px;box-shadow:0 12px 40px rgba(11,31,58,.4);max-height:90vh;
  display:flex;flex-direction:column}
.vb-modal h3{margin:0;font-size:17px}
.vb-modal-msg{margin:10px 0 16px;line-height:1.8;white-space:pre-wrap;overflow-wrap:anywhere}
.vb-modal-btns{display:flex;gap:8px}
.vb-modal-btns button{flex:1;border:none;border-radius:12px;padding:11px 14px;
  color:#fff;font-size:15px;font-weight:700;font-family:inherit;cursor:pointer}
.vb-modal-items{display:flex;flex-direction:column;gap:6px;overflow-y:auto;
  margin:10px 0 4px;max-height:50vh}
.vb-modal-item{border:1px solid #C7D3E0;border-radius:10px;background:#F2F5F9;
  color:#16283F;padding:11px 12px;font-size:15px;text-align:right;
  font-family:inherit;cursor:pointer;overflow-wrap:anywhere}
.vb-modal-item:hover{background:#FDEBD7}
@media (max-width:520px){.vb-tool{flex-basis:30%}.vb-editor{min-height:240px}}
`;

  function injectCss() {
    if (typeof document === 'undefined') return;
    if (document.getElementById('vb-app-css')) return;
    var style = document.createElement('style');
    style.id = 'vb-app-css';
    style.textContent = CSS;
    document.head.appendChild(style);
  }

  /* ---------- ثوابت التصميم (كما في الأصل) ---------- */
  var TYPES = [
    { type: 'BUTTON', ar: 'زر', en: 'Button' },
    { type: 'TEXTBOX', ar: 'مربع نص', en: 'TextBox' },
    { type: 'LABEL', ar: 'عنوان', en: 'Label' },
    { type: 'CHECKBOX', ar: 'مربع اختيار', en: 'CheckBox' },
    { type: 'RADIO', ar: 'زر اختيار', en: 'RadioButton' },
    { type: 'COMBO', ar: 'قائمة منسدلة', en: 'ComboBox' },
    { type: 'LIST', ar: 'قائمة', en: 'ListBox' }
  ];
  function typeAr(t) {
    for (var i = 0; i < TYPES.length; i++) if (TYPES[i].type === t) return TYPES[i].ar;
    return t;
  }
  function typeEn(t) {
    for (var i = 0; i < TYPES.length; i++) if (TYPES[i].type === t) return TYPES[i].en;
    return t;
  }

  var PALETTE = [
    0xFFFFFFFF, 0xFF000000, 0xFF0000FF, 0xFF008000, 0xFFFF0000, 0xFFFFFF00,
    0xFFFFA500, 0xFFFFC0CB, 0xFF800080, 0xFF87CEEB, 0xFF808080, 0xFFA52A2A
  ].map(function (c) { return c | 0; });

  /* label, snippet (| = موضع المؤشر بعد الإدراج) */
  var COMMANDS = [
    ['Dim', 'Dim | As Integer'],
    ['If', 'If | Then\n    \nEnd If'],
    ['ElseIf', 'ElseIf | Then\n    '],
    ['Else', 'Else\n    |'],
    ['End If', 'End If'],
    ['Select Case', 'Select Case |\n    Case 1\n        \n    Case Else\n        \nEnd Select'],
    ['Case', 'Case |'],
    ['For..Next', 'For i = 1 To |\n    \nNext'],
    ['Do While', 'Do While |\n    \nLoop'],
    ['While', 'While |\n    \nEnd While'],
    ['MessageBox.Show', 'MessageBox.Show("|")'],
    ['MsgBox', 'MsgBox("|")'],
    ['Val', 'Val(|)'],
    ['IIf', 'IIf(|, "ناجح", "راسب")'],
    ['Mod', ' Mod '],
    ['& دمج نصوص', ' & '],
    ['.Text', '.Text'],
    ['.Checked', '.Checked'],
    ['.BackColor', '.BackColor = Color.|'],
    ['.ForeColor', '.ForeColor = Color.|'],
    ['Items.Add', '.Items.Add(|)'],
    ['Items.Clear()', '.Items.Clear()'],
    ['Me.BackColor', 'Me.BackColor = Color.|'],
    ['+ - * /', ' | '],
    ['\\ قسمة صحيحة', ' \\ '],
    ['^ أس', ' ^ '],
    ['>=', ' >= '],
    ['<=', ' <= '],
    ['<> لا يساوي', ' <> '],
    ['= يساوي', ' = '],
    ['And', ' And '],
    ['Or', ' Or '],
    ['Not', 'Not '],
    ["' تعليق", "' |"],
    ['"نص"', '"|"'],
    ['سطر جديد', '\n|']
  ];

  var EXAMPLE_NAMES = [
    'خلفية ملونة (Me.BackColor)',
    'ناجح أم راسب (IIf)',
    'جدول الضرب (For وListBox)',
    'زوجي أم فردي (Mod)'
  ];

  var STORAGE_KEY = 'manasat-vb-design';
  var FORM_TEXT = '#16283F';
  var FORM_MUTED = '#5B6B7F';

  /* لون ARGB (موقّع) -> لون CSS */
  function cssColor(argb) {
    var u = argb >>> 0;
    var a = (u >>> 24) & 255;
    var r = (u >>> 16) & 255;
    var g = (u >>> 8) & 255;
    var b = u & 255;
    if (a === 255) {
      return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
    }
    return 'rgba(' + r + ',' + g + ',' + b + ',' + (a / 255) + ')';
  }
  function fontOf(c, def) { return c.fontSize > 0 ? c.fontSize : def; }
  function foreOf(c) { return c.foreColor !== 0 ? cssColor(c.foreColor) : FORM_TEXT; }

  /* ================================================================
   * إنشاء نسخة المحرر داخل عنصر
   * ================================================================ */
  function createApp(container) {
    /* حالة التصميم */
    var S = {
      formTitle: 'Form1',
      formBackColor: 0, // 0 = أبيض
      formCode: '',
      controls: [],
      selected: null,    // null = النموذج نفسه
      codeTarget: null,  // null = كود النموذج
      mode: 'design'     // 'design' | 'code' | 'run'
    };
    /* حالة التشغيل */
    var R = {
      ctrls: [],
      formTitle: 'Form1',
      formBackColor: 0,
      formForeColor: 0,
      pendingMessages: [],
      closeRequested: false,
      busy: false
    };
    var refs = {};       // عناصر DOM الحالية (تُبنى مع كل عرض)
    var toastTimer = null;
    var modalChain = Promise.resolve();
    var destroyed = false;

    /* ---------- أدوات DOM ---------- */
    function h(tag, cls, text) {
      var e = document.createElement(tag);
      if (cls) e.className = cls;
      if (text != null) e.textContent = text;
      return e;
    }
    function btn(cls, text, onclick) {
      var b = h('button', cls, text);
      b.type = 'button';
      if (onclick) b.addEventListener('click', onclick);
      return b;
    }

    /* ---------- الحفظ التلقائي (localStorage + JSON بنفس شكل الأصل) ---------- */
    function save() {
      try {
        var root = {
          title: S.formTitle,
          backColor: S.formBackColor,
          formCode: S.formCode,
          controls: S.controls.map(function (c) {
            return {
              type: c.type, name: c.name, text: c.text,
              back: c.backColor, fore: c.foreColor, font: c.fontSize,
              checked: c.checked, code: c.code, items: c.items.slice()
            };
          })
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(root));
      } catch (e) {
        /* الحفظ التلقائي لا يجب أن يعطّل الشاشة أبدًا */
      }
    }
    function load() {
      var json = null;
      try { json = localStorage.getItem(STORAGE_KEY); } catch (e) { /* تجاهل */ }
      if (!json) { loadStarter(); return; }
      try {
        var root = JSON.parse(json);
        S.formTitle = typeof root.title === 'string' ? root.title : 'Form1';
        S.formBackColor = root.backColor | 0;
        S.formCode = typeof root.formCode === 'string' ? root.formCode : '';
        S.controls = [];
        var arr = Array.isArray(root.controls) ? root.controls : [];
        arr.forEach(function (o) {
          if (!o || !o.type || !o.name) return;
          var known = TYPES.some(function (t) { return t.type === o.type; });
          if (!known) return;
          S.controls.push({
            type: o.type, name: String(o.name),
            text: typeof o.text === 'string' ? o.text : '',
            backColor: o.back | 0, foreColor: o.fore | 0,
            fontSize: o.font | 0, checked: !!o.checked,
            items: Array.isArray(o.items) ? o.items.map(String) : [],
            code: typeof o.code === 'string' ? o.code : ''
          });
        });
      } catch (e) {
        loadStarter();
      }
    }
    /* نموذج بداية بسيط عند أول فتح. */
    function loadStarter() {
      S.formTitle = 'برنامجي الأول';
      S.formBackColor = 0;
      S.formCode = '';
      S.controls = [];
      var label = newCtrl('LABEL', 'Label1');
      label.text = 'مرحبًا بك في فيجوال بيسك!';
      label.fontSize = 18;
      S.controls.push(label);
      var button = newCtrl('BUTTON', 'Button1');
      button.text = 'اضغط هنا';
      button.code = 'MessageBox.Show("أهلًا بك في أول برنامج لك!")';
      S.controls.push(button);
    }
    function newCtrl(type, name) {
      return {
        type: type, name: name, text: '', backColor: 0, foreColor: 0,
        fontSize: 0, checked: false, items: [], code: ''
      };
    }
    function findCtrl(name) {
      for (var i = 0; i < S.controls.length; i++) {
        if (S.controls[i].name.toLowerCase() === String(name).toLowerCase()) {
          return S.controls[i];
        }
      }
      return null;
    }
    function uniqueName(base) {
      var n = 1;
      while (findCtrl(base + n)) n++;
      return base + n;
    }

    /* ---------- تنبيهات ونوافذ ---------- */
    var toastEl = h('div', 'vb-toast');
    function toast(msg) {
      toastEl.textContent = msg;
      toastEl.classList.add('vb-show');
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(function () {
        toastEl.classList.remove('vb-show');
      }, 2800);
    }

    /* نافذة حوار: {title, message, buttons:[{label,kind,value}], items:[...], cancelable}
       ترجع Promise بقيمة الزر/العنصر المختار أو null عند الإلغاء. */
    function modal(opts) {
      var p = modalChain.then(function () { return openModal(opts); });
      modalChain = p.then(function () {}, function () {});
      return p;
    }
    function openModal(opts) {
      return new Promise(function (resolve) {
        var overlay = h('div', 'vb-modal-overlay');
        var card = h('div', 'vb-modal');
        card.setAttribute('role', 'dialog');
        card.setAttribute('aria-modal', 'true');
        card.appendChild(h('h3', null, opts.title || ''));
        if (opts.message != null) card.appendChild(h('div', 'vb-modal-msg', opts.message));
        var done = false;
        function finish(value) {
          if (done) return;
          done = true;
          document.removeEventListener('keydown', onKey, true);
          if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
          resolve(value);
        }
        function onKey(e) {
          if (e.key === 'Escape' && opts.cancelable !== false) {
            e.preventDefault();
            finish(null);
          }
        }
        if (opts.items) {
          var list = h('div', 'vb-modal-items');
          opts.items.forEach(function (item, i) {
            list.appendChild(btn('vb-modal-item', item, function () { finish(i); }));
          });
          card.appendChild(list);
        }
        var btns = h('div', 'vb-modal-btns');
        (opts.buttons || [{ label: 'حسنًا', kind: 'teal', value: true }])
          .forEach(function (b) {
            var el = btn('vb-btn-' + (b.kind || 'teal'), b.label, function () {
              finish(b.value);
            });
            btns.appendChild(el);
          });
        card.appendChild(btns);
        overlay.appendChild(card);
        overlay.addEventListener('click', function (e) {
          if (e.target === overlay && opts.cancelable !== false) finish(null);
        });
        document.addEventListener('keydown', onKey, true);
        document.body.appendChild(overlay);
        var first = card.querySelector('.vb-modal-btns button, .vb-modal-item');
        if (first) first.focus();
      });
    }
    function confirmDlg(title, message, okLabel, danger) {
      return modal({
        title: title, message: message,
        buttons: [
          { label: okLabel, kind: danger ? 'red' : 'teal', value: true },
          { label: 'إلغاء', kind: 'navy', value: false }
        ]
      }).then(function (v) { return v === true; });
    }
    function messageDlg(title, message, cancelable) {
      return modal({
        title: title, message: message, cancelable: cancelable,
        buttons: [{ label: 'حسنًا', kind: 'teal', value: true }]
      });
    }

    /* ---------- هيكل الشاشة ---------- */
    var root = h('div', 'vb-root');
    root.setAttribute('dir', 'rtl');
    root.setAttribute('lang', 'ar');

    var header = h('div', 'vb-header');
    header.appendChild(h('h2', null, 'مصمم فيجوال بيسك'));
    header.appendChild(h('p', null,
      'الصف الثاني — الوحدة الخامسة: البرمجة بلغة فيجوال بيسك'));
    root.appendChild(header);

    var tabsRow = h('div', 'vb-tabs');
    var tabBtns = {};
    [['design', 'التصميم'], ['code', 'الكود'], ['run', 'تشغيل ▶']].forEach(function (pair) {
      var b = btn('vb-tab', pair[1], function () { switchMode(pair[0]); });
      tabBtns[pair[0]] = b;
      tabsRow.appendChild(b);
    });
    root.appendChild(tabsRow);

    var content = h('div', 'vb-content');
    root.appendChild(content);
    root.appendChild(toastEl);

    function switchMode(target) {
      if (target === S.mode || destroyed) return;
      if (S.mode === 'design' && !commitName()) return;
      if (S.mode === 'code') saveCodeEditor();
      if (target === 'run') initRunState();
      S.mode = target;
      render();
      save();
    }
    function render() {
      Object.keys(tabBtns).forEach(function (k) {
        tabBtns[k].classList.toggle('vb-active', k === S.mode);
      });
      refs = {};
      content.innerHTML = '';
      if (S.mode === 'design') content.appendChild(buildDesign());
      else if (S.mode === 'code') content.appendChild(buildCode());
      else content.appendChild(buildRun());
    }
    function renderKeepScroll() {
      var y = window.scrollY || 0;
      render();
      window.scrollTo(0, y);
    }

    /* ================================================================
     * حالة «التصميم»
     * ================================================================ */
    function buildDesign() {
      var body = h('div');

      var topRow = h('div', 'vb-row');
      topRow.appendChild(btn('vb-btn vb-btn-orange vb-flex1', 'أمثلة من الكتاب',
        pickExample));
      topRow.appendChild(btn('vb-btn vb-btn-navy vb-flex1', 'نموذج جديد',
        confirmNewForm));
      body.appendChild(topRow);

      body.appendChild(h('div', 'vb-tools-title', 'أضف أداة إلى النموذج:'));
      var tools = h('div', 'vb-tools');
      TYPES.forEach(function (t) {
        var chip = btn('vb-tool', null, function () { addControl(t.type); });
        chip.appendChild(document.createTextNode(t.ar));
        chip.appendChild(h('small', null, t.en));
        tools.appendChild(chip);
      });
      body.appendChild(tools);

      body.appendChild(formPreview());
      body.appendChild(selectedActions());
      body.appendChild(propertiesCard());

      body.appendChild(h('div', 'vb-note',
        'محاكاة تعليمية مبسطة: الأدوات مرتبة عموديًا بترتيب إضافتها، ' +
        'ولا توجد قاعدة بيانات Access ولا ربط بيانات في هذه المحاكاة.'));
      return body;
    }

    function addControl(type) {
      if (!commitName()) return;
      var c = newCtrl(type, uniqueName(typeEn(type)));
      if (type === 'BUTTON' || type === 'LABEL' ||
          type === 'CHECKBOX' || type === 'RADIO') {
        c.text = c.name;
      }
      if (type === 'COMBO') c.items = ['عنصر 1', 'عنصر 2', 'عنصر 3'];
      S.controls.push(c);
      S.selected = c;
      S.codeTarget = c;
      save();
      render();
      if (refs.previewRows && refs.previewRows.get(c)) {
        refs.previewRows.get(c).scrollIntoView({ block: 'nearest' });
      }
      toast('أُضيفت أداة ' + c.name + '. عدّل خصائصها بالأسفل.');
    }

    function formPreview() {
      var card = h('div', 'vb-card');

      var titleBar = h('div',
        'vb-form-titlebar' + (S.selected === null ? ' vb-selected' : ''));
      refs.designTitle = h('div', 'vb-form-title', S.formTitle);
      titleBar.appendChild(refs.designTitle);
      titleBar.appendChild(h('span', 'vb-form-tag', 'Form1'));
      titleBar.addEventListener('click', function () { selectCtrl(null); });
      card.appendChild(titleBar);

      var formBody = h('div', 'vb-form-body');
      formBody.style.background =
        S.formBackColor !== 0 ? cssColor(S.formBackColor) : '#fff';
      formBody.addEventListener('click', function (e) {
        if (e.target === formBody) selectCtrl(null);
      });
      if (S.controls.length === 0) {
        formBody.appendChild(h('div', 'vb-form-empty',
          'النموذج فارغ. أضف أداة من شريط الأدوات بالأعلى، ' +
          'ثم اكتب كودها من قسم «الكود» وجرّبها في «تشغيل».'));
      }
      refs.previewWidgets = new Map();
      refs.previewTags = new Map();
      refs.previewRows = new Map();
      S.controls.forEach(function (c) { formBody.appendChild(previewRow(c)); });
      card.appendChild(formBody);
      return card;
    }

    function previewRow(c) {
      var isSelected = c === S.selected;
      var row = h('div', 'vb-pv-row' + (isSelected ? ' vb-selected' : ''));
      var widget = previewWidget(c);
      widget.classList.add('vb-pv-widget');
      row.appendChild(widget);
      var tag = h('span', 'vb-pv-tag', c.name);
      row.appendChild(tag);
      refs.previewWidgets.set(c, widget);
      refs.previewTags.set(c, tag);
      refs.previewRows.set(c, row);
      row.addEventListener('click', function () { selectCtrl(c); });
      return row;
    }

    function previewWidget(c) {
      var fore = foreOf(c);
      var w;
      switch (c.type) {
        case 'BUTTON':
          w = h('div', 'vb-pv-btn', c.text);
          w.style.background = c.backColor !== 0 ? cssColor(c.backColor) : '#E8EDF3';
          w.style.color = fore;
          w.style.fontSize = fontOf(c, 16) + 'px';
          return w;
        case 'TEXTBOX':
          w = h('div', 'vb-pv-textbox', c.text === '' ? c.name : c.text);
          w.style.background = c.backColor !== 0 ? cssColor(c.backColor) : '#fff';
          w.style.color = c.text === '' ? FORM_MUTED : fore;
          w.style.fontSize = fontOf(c, 15) + 'px';
          return w;
        case 'LABEL':
          w = h('div', null, c.text);
          w.style.color = fore;
          w.style.fontSize = fontOf(c, 16) + 'px';
          if (c.backColor !== 0) {
            w.style.background = cssColor(c.backColor);
            w.style.borderRadius = '8px';
            w.style.padding = '6px 8px';
          }
          return w;
        case 'CHECKBOX':
        case 'RADIO':
          w = h('div', null,
            (c.type === 'CHECKBOX' ? (c.checked ? '☑ ' : '☐ ')
                                   : (c.checked ? '◉ ' : '○ ')) + c.text);
          w.style.color = fore;
          w.style.fontSize = fontOf(c, 16) + 'px';
          w.style.padding = '6px';
          if (c.backColor !== 0) {
            w.style.background = cssColor(c.backColor);
            w.style.borderRadius = '8px';
          }
          return w;
        case 'COMBO': {
          w = h('div', 'vb-pv-combo');
          w.style.background = c.backColor !== 0 ? cssColor(c.backColor) : '#fff';
          var shown = c.text !== '' ? c.text
            : (c.items.length ? c.items[0] : c.name);
          var shownEl = h('span', 'vb-pv-shown', shown);
          shownEl.style.color = fore;
          shownEl.style.fontSize = fontOf(c, 15) + 'px';
          w.appendChild(shownEl);
          w.appendChild(h('span', 'vb-pv-arrow', '▾'));
          return w;
        }
        default: // LIST
          w = h('div', 'vb-pv-list');
          w.style.background = c.backColor !== 0 ? cssColor(c.backColor) : '#fff';
          fillPreviewItems(w, c);
          return w;
      }
    }

    function fillPreviewItems(box, c) {
      box.innerHTML = '';
      if (c.items.length === 0) {
        var empty = h('div', null, '(قائمة فارغة)');
        empty.style.color = FORM_MUTED;
        empty.style.fontSize = '13px';
        box.appendChild(empty);
        return;
      }
      var shown = Math.min(c.items.length, 8);
      for (var i = 0; i < shown; i++) {
        var item = h('div', null, c.items[i]);
        item.style.color = foreOf(c);
        item.style.fontSize = fontOf(c, 15) + 'px';
        box.appendChild(item);
      }
      if (c.items.length > shown) {
        var more = h('div', null, '…');
        more.style.color = FORM_MUTED;
        box.appendChild(more);
      }
    }

    function selectCtrl(c) {
      if (c === S.selected) return;
      if (!commitName()) return;
      S.selected = c;
      if (c !== null) S.codeTarget = c;
      renderKeepScroll();
    }

    function selectedActions() {
      var row = h('div', 'vb-actions');
      if (S.selected === null) {
        row.appendChild(btn('vb-btn vb-btn-teal vb-flex1',
          'كود حدث النموذج (الضغط على الخلفية)', function () {
            S.codeTarget = null;
            switchMode('code');
          }));
        return row;
      }
      var c = S.selected;
      var codeBtn = btn('vb-btn vb-btn-teal', 'كود الحدث', function () {
        S.codeTarget = c;
        switchMode('code');
      });
      codeBtn.style.flex = '1.2';
      row.appendChild(codeBtn);
      var up = btn('vb-btn vb-btn-navy', '↑', function () { moveSelected(-1); });
      up.style.flex = '0.6';
      up.title = 'نقل الأداة لأعلى';
      row.appendChild(up);
      var down = btn('vb-btn vb-btn-navy', '↓', function () { moveSelected(1); });
      down.style.flex = '0.6';
      down.title = 'نقل الأداة لأسفل';
      row.appendChild(down);
      var del = btn('vb-btn vb-btn-red', 'حذف', function () { confirmDelete(c); });
      del.style.flex = '0.9';
      row.appendChild(del);
      return row;
    }

    function moveSelected(dir) {
      if (S.selected === null || !commitName()) return;
      var i = S.controls.indexOf(S.selected);
      var j = i + dir;
      if (j < 0 || j >= S.controls.length) return;
      S.controls.splice(i, 1);
      S.controls.splice(j, 0, S.selected);
      save();
      renderKeepScroll();
    }

    function confirmDelete(c) {
      if (!commitName()) return;
      confirmDlg('حذف الأداة',
        'حذف الأداة ' + c.name + ' وكودها من النموذج؟', 'حذف', true)
        .then(function (ok) {
          if (!ok) return;
          S.controls = S.controls.filter(function (x) { return x !== c; });
          if (S.selected === c) S.selected = null;
          if (S.codeTarget === c) S.codeTarget = null;
          save();
          renderKeepScroll();
        });
    }

    function confirmNewForm() {
      confirmDlg('نموذج جديد',
        'سيتم مسح النموذج الحالي بكل أدواته وأكواده والبدء من الصفر. متابعة؟',
        'نموذج جديد', false).then(function (ok) {
        if (!ok) return;
        S.formTitle = 'Form1';
        S.formBackColor = 0;
        S.formCode = '';
        S.controls = [];
        S.selected = null;
        S.codeTarget = null;
        save();
        S.mode = 'design';
        render();
        toast('نموذج جديد فارغ. أضف أدواتك من شريط الأدوات.');
      });
    }

    /* ---------- خصائص الأداة المختارة أو النموذج ---------- */
    function fieldLabel(s) { return h('div', 'vb-field-label', s); }
    function textInput(value, placeholder, ltr) {
      var e = h('input', 'vb-input' + (ltr ? ' vb-input-ltr' : ''));
      e.type = 'text';
      e.value = value;
      e.placeholder = placeholder || '';
      e.setAttribute('autocomplete', 'off');
      e.setAttribute('autocapitalize', 'off');
      e.spellcheck = false;
      return e;
    }

    function propertiesCard() {
      var card = h('div', 'vb-props');
      refs.nameInput = null;
      refs.propsHeading = null;

      if (S.selected === null) {
        card.appendChild(h('h3', null, 'خصائص النموذج Form1'));
        card.appendChild(fieldLabel('عنوان النموذج (Text):'));
        var titleField = textInput(S.formTitle, 'عنوان يظهر أعلى النموذج', false);
        titleField.addEventListener('input', function () {
          S.formTitle = titleField.value;
          if (refs.designTitle) refs.designTitle.textContent = S.formTitle;
          save();
        });
        card.appendChild(titleField);
        card.appendChild(fieldLabel('لون الخلفية (BackColor):'));
        card.appendChild(paletteRow(true));
        card.appendChild(h('div', 'vb-hint',
          'في الكود نشير إلى النموذج بـ Me، مثل:\nMe.BackColor = Color.Blue'));
        return card;
      }

      var c = S.selected;
      refs.propsHeading = h('h3', null,
        'خصائص: ' + c.name + ' (' + typeAr(c.type) + ' ' + typeEn(c.type) + ')');
      card.appendChild(refs.propsHeading);

      card.appendChild(fieldLabel('الاسم في الكود (Name):'));
      refs.nameInput = textInput(c.name, 'مثل: btnCheck', true);
      refs.nameInput.addEventListener('blur', function () { commitName(); });
      refs.nameInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') refs.nameInput.blur();
      });
      card.appendChild(refs.nameInput);

      card.appendChild(fieldLabel(c.type === 'TEXTBOX'
        ? 'النص الابتدائي داخل المربع (Text):'
        : 'النص الظاهر على الأداة (Text):'));
      var textField = textInput(c.text, 'النص الظاهر', false);
      textField.addEventListener('input', function () {
        c.text = textField.value;
        updatePreviewText(c);
        save();
      });
      card.appendChild(textField);

      card.appendChild(fieldLabel('لون الخلفية (BackColor):'));
      card.appendChild(paletteRow(true));
      card.appendChild(fieldLabel('لون النص (ForeColor):'));
      card.appendChild(paletteRow(false));

      card.appendChild(fieldLabel('حجم الخط:'));
      card.appendChild(fontSizeRow(c));

      if (c.type === 'CHECKBOX' || c.type === 'RADIO') {
        var toggle = btn(
          'vb-btn ' + (c.checked ? 'vb-btn-green' : 'vb-btn-navy'),
          'محدد عند بدء التشغيل (Checked): ' + (c.checked ? 'نعم ✓' : 'لا'),
          function () {
            if (!commitName()) return;
            c.checked = !c.checked;
            if (c.checked && c.type === 'RADIO') {
              S.controls.forEach(function (other) {
                if (other !== c && other.type === 'RADIO') other.checked = false;
              });
            }
            save();
            renderKeepScroll();
          });
        toggle.style.width = '100%';
        toggle.style.marginTop = '12px';
        card.appendChild(toggle);
      }

      if (c.type === 'COMBO' || c.type === 'LIST') {
        card.appendChild(fieldLabel(
          'العناصر الابتدائية (Items) — عنصر في كل سطر:'));
        var itemsField = h('textarea', 'vb-input');
        itemsField.value = c.items.join('\n');
        itemsField.placeholder = 'أحمر\nأخضر\nأزرق';
        itemsField.rows = 3;
        itemsField.setAttribute('autocomplete', 'off');
        itemsField.spellcheck = false;
        itemsField.addEventListener('input', function () {
          var s = itemsField.value;
          c.items = [];
          if (s !== '') {
            c.items = s.split('\n');
            while (c.items.length && c.items[c.items.length - 1] === '') {
              c.items.pop();
            }
          }
          if (c.type === 'LIST' && refs.previewWidgets && refs.previewWidgets.get(c)) {
            fillPreviewItems(refs.previewWidgets.get(c), c);
          } else {
            updatePreviewText(c);
          }
          save();
        });
        card.appendChild(itemsField);
        card.appendChild(h('div', 'vb-hint',
          'بالكود نضيف عنصرًا بـ ' + c.name + '.Items.Add(...) ' +
          'ونمسح القائمة بـ ' + c.name + '.Items.Clear()'));
      }
      return card;
    }

    /* تحديث معاينة الأداة المختارة في مكانها أثناء الكتابة. */
    function updatePreviewText(c) {
      if (!refs.previewWidgets) return;
      var w = refs.previewWidgets.get(c);
      if (!w) return;
      switch (c.type) {
        case 'TEXTBOX':
          w.textContent = c.text === '' ? c.name : c.text;
          w.style.color = c.text === '' ? FORM_MUTED : foreOf(c);
          break;
        case 'CHECKBOX':
          w.textContent = (c.checked ? '☑ ' : '☐ ') + c.text;
          break;
        case 'RADIO':
          w.textContent = (c.checked ? '◉ ' : '○ ') + c.text;
          break;
        case 'COMBO': {
          var shownEl = w.querySelector('.vb-pv-shown');
          if (shownEl) {
            shownEl.textContent = c.text !== '' ? c.text
              : (c.items.length ? c.items[0] : c.name);
          }
          break;
        }
        case 'LIST':
          fillPreviewItems(w, c);
          break;
        default:
          w.textContent = c.text;
      }
    }

    function paletteRow(isBack) {
      var row = h('div', 'vb-palette');
      var current = S.selected === null ? S.formBackColor
        : (isBack ? S.selected.backColor : S.selected.foreColor);
      var def = btn('vb-swatch vb-swatch-default' +
        (current === 0 ? ' vb-active' : ''), 'افتراضي',
        function () { applyColor(isBack, 0); });
      row.appendChild(def);
      PALETTE.forEach(function (color) {
        var chip = btn('vb-swatch' + (current === color ? ' vb-active' : ''), '',
          function () { applyColor(isBack, color); });
        chip.style.background = cssColor(color);
        chip.title = cssColor(color);
        chip.setAttribute('aria-label', 'لون ' + cssColor(color));
        row.appendChild(chip);
      });
      return row;
    }

    function applyColor(isBack, color) {
      if (!commitName()) return;
      if (S.selected === null) S.formBackColor = color;
      else if (isBack) S.selected.backColor = color;
      else S.selected.foreColor = color;
      save();
      renderKeepScroll();
    }

    function fontSizeRow(c) {
      var row = h('div', 'vb-fontrow');
      [0, 14, 16, 18, 20, 24].forEach(function (size) {
        row.appendChild(btn('vb-fontchip' + (c.fontSize === size ? ' vb-active' : ''),
          size === 0 ? 'افتراضي' : String(size), function () {
            if (!commitName()) return;
            c.fontSize = size;
            save();
            renderKeepScroll();
          }));
      });
      return row;
    }

    /* تطبيق تغيير اسم الأداة مع التحقق، وتحديث الإشارات إليه في الأكواد. */
    function commitName() {
      if (!refs.nameInput || S.selected === null) return true;
      var newName = refs.nameInput.value.trim();
      var oldName = S.selected.name;
      if (newName === oldName) return true;
      var problem = null;
      if (newName === '') {
        problem = 'اسم الأداة (Name) لا يكون فارغًا.';
      } else if (!isValidName(newName)) {
        problem = 'الاسم «' + newName + '» غير صالح. الاسم يبدأ بحرف، ' +
          'ويحتوي حروفًا وأرقامًا و_ فقط، وبدون مسافات.';
      } else if (isReservedName(newName)) {
        problem = 'الاسم «' + newName + '» كلمة محجوزة في فيجوال بيسك، اختر اسمًا آخر.';
      } else {
        var clash = findCtrl(newName);
        if (clash && clash !== S.selected) {
          problem = 'توجد أداة أخرى اسمها ' + clash.name +
            '. اسم كل أداة (Name) يجب أن يكون فريدًا.';
        }
      }
      if (problem !== null) {
        refs.nameInput.value = oldName;
        messageDlg('اسم غير صالح', problem, true);
        return false;
      }
      S.selected.name = newName;
      var esc = oldName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      var pattern;
      try {
        pattern = new RegExp('(?<![A-Za-z0-9_])' + esc + '(?![A-Za-z0-9_])', 'gi');
        S.formCode = S.formCode.replace(pattern, newName);
        S.controls.forEach(function (c) { c.code = c.code.replace(pattern, newName); });
      } catch (e) {
        pattern = new RegExp('(^|[^A-Za-z0-9_])' + esc + '(?![A-Za-z0-9_])', 'gi');
        var rep = function (m, pre) { return pre + newName; };
        S.formCode = S.formCode.replace(pattern, rep);
        S.controls.forEach(function (c) { c.code = c.code.replace(pattern, rep); });
      }
      save();
      /* تحديث في المكان بدل إعادة البناء حتى لا تضيع الكتابة/التركيز */
      if (refs.previewTags && refs.previewTags.get(S.selected)) {
        refs.previewTags.get(S.selected).textContent = newName;
      }
      if (refs.propsHeading) {
        refs.propsHeading.textContent = 'خصائص: ' + newName + ' (' +
          typeAr(S.selected.type) + ' ' + typeEn(S.selected.type) + ')';
      }
      updatePreviewText(S.selected);
      toast('أصبح اسم الأداة ' + newName + '، وحُدّثت الإشارات إليه في الكود.');
      return true;
    }

    function isValidName(name) {
      if (name === '') return false;
      if (!RE_LETTER.test(name.charAt(0))) return false;
      for (var i = 1; i < name.length; i++) {
        if (!RE_LETTER_OR_DIGIT.test(name.charAt(i))) return false;
      }
      return true;
    }
    function isReservedName(name) {
      switch (name.toLowerCase()) {
        case 'me': case 'color': case 'messagebox': case 'msgbox':
        case 'if': case 'then': case 'else': case 'elseif': case 'end':
        case 'select': case 'case': case 'for': case 'next': case 'do':
        case 'loop': case 'while': case 'dim': case 'as': case 'and':
        case 'or': case 'not': case 'mod': case 'true': case 'false':
        case 'val': case 'iif': case 'form1':
          return true;
        default:
          return false;
      }
    }

    /* ================================================================
     * حالة «الكود»
     * ================================================================ */
    function buildCode() {
      var body = h('div');
      body.appendChild(h('div', 'vb-code-title',
        'اختر الأداة لكتابة كود حدث Click الخاص بها:'));

      var selector = h('div', 'vb-selector');
      selector.appendChild(selectorChip('Form1 (النموذج)',
        S.codeTarget === null, null));
      S.controls.forEach(function (c) {
        selector.appendChild(selectorChip(c.name, S.codeTarget === c, c));
      });
      body.appendChild(selector);

      var owner = S.codeTarget === null ? 'Form1' : S.codeTarget.name;
      body.appendChild(h('div', 'vb-signature',
        'Private Sub ' + owner + '_Click(...) Handles ' +
        (S.codeTarget === null ? 'MyBase.Click' : owner + '.Click')));
      body.appendChild(h('div', 'vb-hint',
        'اكتب جسم الحدث فقط، بدون سطر Private Sub وبدون End Sub. ' +
        'هذا الكود يعمل في «تشغيل» عند الضغط على ' +
        (S.codeTarget === null ? 'خلفية النموذج.' : 'الأداة ' + owner + '.')));

      var editor = h('textarea', 'vb-editor');
      editor.value = S.codeTarget === null ? S.formCode : S.codeTarget.code;
      editor.placeholder = "' اكتب كودك هنا...\n' مثال: Me.BackColor = Color.Blue";
      editor.setAttribute('autocomplete', 'off');
      editor.setAttribute('autocapitalize', 'off');
      editor.setAttribute('autocorrect', 'off');
      editor.spellcheck = false;
      editor.setAttribute('aria-label', 'محرر كود حدث ' + owner);
      editor.addEventListener('input', function () {
        saveCodeEditor();
        save();
      });
      editor.addEventListener('keydown', function (e) {
        if (e.key === 'Tab') {
          e.preventDefault();
          insertSnippet('    |');
        }
      });
      refs.codeEditor = editor;
      body.appendChild(editor);

      body.appendChild(commandBar());
      return body;
    }

    function selectorChip(label, active, target) {
      return btn('vb-sel-chip' + (active ? ' vb-active' : ''), label, function () {
        if (target === S.codeTarget) return;
        saveCodeEditor();
        S.codeTarget = target;
        if (target !== null) S.selected = target;
        save();
        renderKeepScroll();
      });
    }

    function saveCodeEditor() {
      if (!refs.codeEditor) return;
      var code = refs.codeEditor.value;
      if (S.codeTarget === null) S.formCode = code;
      else S.codeTarget.code = code;
    }

    /* شريط الأوامر: اضغط الأمر فيُدرج عند المؤشر. */
    function commandBar() {
      var bar = h('div', 'vb-cmdbar');
      bar.appendChild(h('div', 'vb-cmdbar-hint',
        'اضغط الأمر فيظهر في السطر عند المؤشر:'));
      var cmds = h('div', 'vb-cmds');
      COMMANDS.forEach(function (pair) {
        cmds.appendChild(btn('vb-cmd', pair[0], function () {
          insertSnippet(pair[1]);
        }));
      });
      bar.appendChild(cmds);
      return bar;
    }

    function insertSnippet(snippet) {
      var editor = refs.codeEditor;
      if (!editor) return;
      var start = Math.max(0, editor.selectionStart || 0);
      var end = Math.max(start, editor.selectionEnd || 0);
      var cursorMark = snippet.indexOf('|');
      var insert = snippet.replace('|', '');
      editor.value = editor.value.slice(0, start) + insert +
        editor.value.slice(end);
      var pos = start + (cursorMark >= 0 ? cursorMark : insert.length);
      editor.focus();
      editor.setSelectionRange(Math.min(pos, editor.value.length),
        Math.min(pos, editor.value.length));
      saveCodeEditor();
      save();
    }

    /* ================================================================
     * أمثلة جاهزة من الكتاب
     * ================================================================ */
    function pickExample() {
      modal({
        title: 'اختر مثالًا من الكتاب',
        items: EXAMPLE_NAMES,
        buttons: [{ label: 'إلغاء', kind: 'navy', value: null }]
      }).then(function (which) {
        if (which === null || which === undefined) return;
        confirmDlg(EXAMPLE_NAMES[which],
          'سيتم استبدال النموذج الحالي بتصميم المثال وكوده. متابعة؟',
          'تحميل المثال', false).then(function (ok) {
          if (!ok) return;
          loadExample(which);
          save();
          S.mode = 'design';
          render();
          toast('تم تحميل المثال. جرّبه من «تشغيل» أو عدّل تصميمه وكوده.');
        });
      });
    }

    function addExampleCtrl(type, name, text, code) {
      var c = newCtrl(type, name);
      c.text = text;
      c.code = code;
      S.controls.push(c);
      return c;
    }

    function loadExample(which) {
      S.controls = [];
      S.formBackColor = 0;
      S.formCode = '';
      var c;
      switch (which) {
        case 0: // خلفية ملونة
          S.formTitle = 'تغيير لون الخلفية';
          c = addExampleCtrl('LABEL', 'lblInfo',
            'اضغط زرًا لتغيير لون خلفية النموذج', '');
          c.fontSize = 18;
          c = addExampleCtrl('BUTTON', 'btnBlue', 'أزرق',
            'Me.BackColor = Color.Blue');
          c.backColor = 0xFF0000FF | 0; c.foreColor = 0xFFFFFFFF | 0;
          c = addExampleCtrl('BUTTON', 'btnGreen', 'أخضر',
            'Me.BackColor = Color.Green');
          c.backColor = 0xFF008000 | 0; c.foreColor = 0xFFFFFFFF | 0;
          c = addExampleCtrl('BUTTON', 'btnRed', 'أحمر',
            'Me.BackColor = Color.Red');
          c.backColor = 0xFFFF0000 | 0; c.foreColor = 0xFFFFFFFF | 0;
          c = addExampleCtrl('BUTTON', 'btnYellow', 'أصفر',
            'Me.BackColor = Color.Yellow');
          c.backColor = 0xFFFFFF00 | 0; c.foreColor = 0xFF000000 | 0;
          break;
        case 1: // ناجح أم راسب
          S.formTitle = 'ناجح أم راسب';
          addExampleCtrl('LABEL', 'lblDegree', 'أدخل درجة الطالب:', '');
          addExampleCtrl('TEXTBOX', 'txtDegree', '', '');
          addExampleCtrl('BUTTON', 'btnCheck', 'احسب النتيجة',
            'Dim degree As Double\n' +
            'degree = Val(txtDegree.Text)\n' +
            "' IIf(الشرط، قيمة إذا تحقق، قيمة إذا لم يتحقق)\n" +
            'lblResult.Text = IIf(degree >= 50, "ناجح", "راسب")');
          c = addExampleCtrl('LABEL', 'lblResult', 'النتيجة تظهر هنا', '');
          c.fontSize = 20;
          break;
        case 2: // جدول الضرب
          S.formTitle = 'جدول الضرب';
          addExampleCtrl('LABEL', 'lblNumber', 'أدخل العدد:', '');
          addExampleCtrl('TEXTBOX', 'txtNumber', '', '');
          addExampleCtrl('BUTTON', 'btnTable', 'اعرض الجدول',
            'Dim n As Integer\n' +
            'Dim i As Integer\n' +
            'n = Val(txtNumber.Text)\n' +
            'lstTable.Items.Clear()\n' +
            'For i = 1 To 12\n' +
            '    lstTable.Items.Add(n & " × " & i & " = " & (n * i))\n' +
            'Next');
          addExampleCtrl('LIST', 'lstTable', '', '');
          addExampleCtrl('BUTTON', 'btnClear', 'مسح القائمة',
            'lstTable.Items.Clear()');
          break;
        default: // زوجي أم فردي
          S.formTitle = 'زوجي أم فردي';
          addExampleCtrl('LABEL', 'lblNumber', 'أدخل عددًا صحيحًا:', '');
          addExampleCtrl('TEXTBOX', 'txtNumber', '', '');
          addExampleCtrl('BUTTON', 'btnCheck', 'افحص العدد',
            'Dim n As Integer\n' +
            'n = Val(txtNumber.Text)\n' +
            'If n Mod 2 = 0 Then\n' +
            '    lblResult.Text = "زوجي"\n' +
            'Else\n' +
            '    lblResult.Text = "فردي"\n' +
            'End If');
          c = addExampleCtrl('LABEL', 'lblResult', 'النتيجة تظهر هنا', '');
          c.fontSize = 20;
          break;
      }
      S.selected = S.controls.length ? S.controls[0] : null;
      S.codeTarget = S.selected;
    }

    /* ================================================================
     * حالة «تشغيل» — النموذج حيًا
     * ================================================================ */
    function initRunState() {
      R.ctrls = S.controls.map(function (c) {
        return {
          def: c, text: c.text, checked: c.checked,
          backColor: c.backColor, foreColor: c.foreColor,
          items: c.items.slice(), selectedIndex: -1,
          enabled: true, visible: true,
          el: null, input: null, textEl: null, itemEls: []
        };
      });
      R.formTitle = S.formTitle;
      R.formBackColor = S.formBackColor;
      R.formForeColor = 0;
      R.pendingMessages = [];
      R.closeRequested = false;
      R.busy = false;
    }
    function findRun(name) {
      for (var i = 0; i < R.ctrls.length; i++) {
        if (R.ctrls[i].def.name.toLowerCase() === String(name).toLowerCase()) {
          return R.ctrls[i];
        }
      }
      return null;
    }

    function buildRun() {
      var body = h('div');
      var card = h('div', 'vb-card');

      var titleBar = h('div', 'vb-form-titlebar');
      refs.runTitle = h('div', 'vb-form-title', R.formTitle);
      titleBar.appendChild(refs.runTitle);
      var closeMark = btn('vb-form-close', '✕', function (e) {
        e.stopPropagation();
        switchMode('design');
      });
      closeMark.title = 'إيقاف والعودة للتصميم';
      titleBar.appendChild(closeMark);
      titleBar.addEventListener('click', function () {
        runEvent(S.formCode, 'Form1', false);
      });
      card.appendChild(titleBar);

      var runBody = h('div', 'vb-run-body');
      runBody.style.background =
        R.formBackColor !== 0 ? cssColor(R.formBackColor) : '#fff';
      runBody.addEventListener('click', function (e) {
        if (e.target === runBody) runEvent(S.formCode, 'Form1', false);
      });
      refs.runBody = runBody;
      if (R.ctrls.length === 0) {
        runBody.appendChild(h('div', 'vb-form-empty',
          'النموذج فارغ. ارجع إلى «التصميم» وأضف أدوات أولًا.'));
      }
      R.ctrls.forEach(function (rc) {
        var widget = runWidget(rc);
        rc.el = widget;
        widget.classList.add('vb-run-widget');
        if (!rc.visible) widget.style.display = 'none';
        runBody.appendChild(widget);
      });
      card.appendChild(runBody);
      body.appendChild(card);

      body.appendChild(h('div', 'vb-hint',
        'جرّب برنامجك كما سيراه المستخدم: اكتب في مربعات النص واضغط الأزرار. ' +
        'الضغط على خلفية النموذج ينفذ كود حدث النموذج.'));

      var row = h('div', 'vb-row');
      row.style.marginTop = '10px';
      var stop = btn('vb-btn vb-btn-red', 'إيقاف والعودة للتصميم', function () {
        switchMode('design');
      });
      stop.style.flex = '1.3';
      row.appendChild(stop);
      row.appendChild(btn('vb-btn vb-btn-teal vb-flex1', 'إعادة تشغيل',
        function () {
          initRunState();
          renderKeepScroll();
          toast('أُعيد تشغيل النموذج من حالة التصميم.');
        }));
      body.appendChild(row);
      return body;
    }

    function runWidget(rc) {
      var c = rc.def;
      var fore = rc.foreColor !== 0 ? cssColor(rc.foreColor) : FORM_TEXT;
      var w;
      switch (c.type) {
        case 'BUTTON':
          w = btn('vb-run-btn', rc.text, function () {
            runEvent(c.code, c.name, true);
          });
          w.style.fontSize = fontOf(c, 16) + 'px';
          w.style.color = fore;
          if (rc.backColor !== 0) w.style.background = cssColor(rc.backColor);
          rc.textEl = w;
          return w;
        case 'TEXTBOX':
          w = h('input', 'vb-run-input');
          w.type = 'text';
          w.value = rc.text;
          w.placeholder = c.name;
          w.style.fontSize = fontOf(c, 16) + 'px';
          w.style.color = fore;
          if (rc.backColor !== 0) w.style.background = cssColor(rc.backColor);
          w.setAttribute('autocomplete', 'off');
          rc.input = w;
          return w;
        case 'LABEL':
          w = h('div', 'vb-run-label', rc.text);
          w.style.fontSize = fontOf(c, 16) + 'px';
          w.style.color = fore;
          if (rc.backColor !== 0) {
            w.style.background = cssColor(rc.backColor);
            w.style.borderRadius = '8px';
            w.style.padding = '6px 8px';
          }
          w.addEventListener('click', function () {
            runEvent(c.code, c.name, false);
          });
          rc.textEl = w;
          return w;
        case 'CHECKBOX':
        case 'RADIO': {
          w = h('label', 'vb-run-check');
          w.style.fontSize = fontOf(c, 16) + 'px';
          w.style.color = fore;
          if (rc.backColor !== 0) w.style.background = cssColor(rc.backColor);
          var input = h('input');
          input.type = c.type === 'CHECKBOX' ? 'checkbox' : 'radio';
          if (c.type === 'RADIO') input.name = 'vb-radio-' + Math.random().toString(36).slice(2);
          input.checked = rc.checked;
          input.addEventListener('click', function () {
            if (c.type === 'CHECKBOX') rc.checked = input.checked;
            else selectRadio(rc);
            runEvent(c.code, c.name, false);
          });
          rc.input = input;
          var span = h('span', null, rc.text);
          rc.textEl = span;
          w.appendChild(input);
          w.appendChild(span);
          return w;
        }
        case 'COMBO': {
          w = h('div', 'vb-run-combo');
          if (rc.backColor !== 0) w.style.background = cssColor(rc.backColor);
          var comboInput = h('input');
          comboInput.type = 'text';
          comboInput.value = rc.text;
          comboInput.placeholder = c.name;
          comboInput.style.fontSize = fontOf(c, 16) + 'px';
          comboInput.style.color = fore;
          comboInput.setAttribute('autocomplete', 'off');
          rc.input = comboInput;
          var arrow = btn('', '▾', function () { pickComboItem(rc); });
          arrow.setAttribute('aria-label', 'اختر عنصرًا من ' + c.name);
          rc.arrowEl = arrow;
          w.appendChild(comboInput);
          w.appendChild(arrow);
          return w;
        }
        default: { // LIST
          w = h('div', 'vb-run-list');
          if (rc.backColor !== 0) w.style.background = cssColor(rc.backColor);
          rc.itemEls = [];
          rc.items.forEach(function (item, i) {
            w.appendChild(listItemView(rc, i));
          });
          return w;
        }
      }
    }

    function listItemView(rc, index) {
      var item = h('div', 'vb-run-item', rc.items[index]);
      item.style.fontSize = fontOf(rc.def, 15) + 'px';
      paintListItem(rc, item, index);
      item.addEventListener('click', function () {
        setRunSelectedIndex(rc, index);
        runEvent(rc.def.code, rc.def.name, false);
      });
      rc.itemEls[index] = item;
      return item;
    }

    function paintListItem(rc, item, index) {
      if (index === rc.selectedIndex) {
        item.classList.add('vb-selected');
        item.style.color = '#fff';
      } else {
        item.classList.remove('vb-selected');
        item.style.color = rc.foreColor !== 0 ? cssColor(rc.foreColor) : FORM_TEXT;
      }
    }

    function setRunSelectedIndex(rc, index) {
      var old = rc.selectedIndex;
      rc.selectedIndex = index;
      if (rc.def.type === 'LIST') {
        if (old >= 0 && old < rc.itemEls.length && rc.itemEls[old]) {
          paintListItem(rc, rc.itemEls[old], old);
        }
        if (index >= 0 && index < rc.itemEls.length && rc.itemEls[index]) {
          paintListItem(rc, rc.itemEls[index], index);
        }
      } else if (rc.def.type === 'COMBO') {
        rc.text = index >= 0 && index < rc.items.length ? rc.items[index] : '';
        if (rc.input) rc.input.value = rc.text;
      }
    }

    function selectRadio(chosen) {
      R.ctrls.forEach(function (rc) {
        if (rc.def.type !== 'RADIO') return;
        rc.checked = rc === chosen;
        if (rc.input) rc.input.checked = rc.checked;
      });
    }

    function pickComboItem(rc) {
      if (rc.items.length === 0) {
        toast('القائمة ' + rc.def.name + ' فارغة. أضف عناصر من التصميم أو بالكود.');
        return;
      }
      modal({
        title: rc.def.name,
        items: rc.items.slice(),
        buttons: [{ label: 'إلغاء', kind: 'navy', value: null }]
      }).then(function (which) {
        if (which === null || which === undefined) return;
        setRunSelectedIndex(rc, which);
        runEvent(rc.def.code, rc.def.name, false);
      });
    }

    /* ---------- تنفيذ كود حدث ---------- */
    function runEvent(code, ownerName, toastIfEmpty) {
      if (R.busy) return;
      if (!code || String(code).trim() === '') {
        if (toastIfEmpty) {
          toast('لا يوجد كود في حدث Click لـ ' + ownerName +
            ' بعد. اكتبه من قسم «الكود».');
        }
        return;
      }
      R.pendingMessages = [];
      R.closeRequested = false;
      var result = runVb(code, runHost);
      var messages = R.pendingMessages.slice();
      R.pendingMessages = [];
      R.busy = true;
      var chain = Promise.resolve();
      messages.forEach(function (msg) {
        chain = chain.then(function () {
          return messageDlg(msg[1] ? msg[1] : 'رسالة', msg[0], false);
        });
      });
      chain.then(function () {
        R.busy = false;
        if (result.error !== null) {
          messageDlg('خطأ في كود ' + ownerName, result.error, true);
        } else if (R.closeRequested) {
          toast('أغلق البرنامج النموذج (Me.Close).');
          switchMode('design');
        }
      });
    }

    /* ---------- مضيف الأدوات للمفسر (نقل عن RunHost) ---------- */
    var runHost = new BaseHost();
    function requireRun(name) {
      var rc = findRun(name);
      if (!rc) {
        throw new HostException('الأداة «' + name + '» غير موجودة في النموذج.');
      }
      return rc;
    }
    function requireCheckable(name) {
      var rc = requireRun(name);
      if (rc.def.type !== 'CHECKBOX' && rc.def.type !== 'RADIO') {
        throw new HostException(
          'الأداة «' + rc.def.name + '» لا تملك خاصية Checked؛ ' +
          'هذه الخاصية لمربع الاختيار CheckBox وزر الاختيار RadioButton.');
      }
      return rc;
    }
    function requireList(name) {
      var rc = requireRun(name);
      if (rc.def.type !== 'COMBO' && rc.def.type !== 'LIST') {
        throw new HostException(
          'الأداة «' + rc.def.name + '» لا تملك Items؛ ' +
          'خاصية Items للقوائم ComboBox وListBox فقط.');
      }
      return rc;
    }

    runHost.controlExists = function (name) { return findRun(name) !== null; };
    runHost.getText = function (name) {
      var rc = requireRun(name);
      if ((rc.def.type === 'TEXTBOX' || rc.def.type === 'COMBO') && rc.input) {
        rc.text = rc.input.value;
        return rc.text;
      }
      if (rc.def.type === 'LIST') {
        return rc.selectedIndex >= 0 && rc.selectedIndex < rc.items.length
          ? rc.items[rc.selectedIndex] : '';
      }
      return rc.text;
    };
    runHost.setText = function (name, value) {
      var rc = requireRun(name);
      if (rc.def.type === 'LIST') {
        throw new HostException(
          'القائمة ' + rc.def.name + ' لا تُكتب بـ Text. ' +
          'أضف عناصر بـ ' + rc.def.name + '.Items.Add(...)');
      }
      rc.text = value;
      if (rc.input && (rc.def.type === 'TEXTBOX' || rc.def.type === 'COMBO')) {
        rc.input.value = value;
      } else if (rc.textEl) {
        rc.textEl.textContent = value;
      }
    };
    runHost.getChecked = function (name) { return requireCheckable(name).checked; };
    runHost.setChecked = function (name, value) {
      var rc = requireCheckable(name);
      if (rc.def.type === 'RADIO' && value) {
        selectRadio(rc);
        return;
      }
      rc.checked = value;
      if (rc.input) rc.input.checked = value;
    };
    runHost.getBackColor = function (name) {
      var rc = requireRun(name);
      return rc.backColor !== 0 ? rc.backColor : (0xFFFFFFFF | 0);
    };
    runHost.setBackColor = function (name, argb) {
      var rc = requireRun(name);
      rc.backColor = argb;
      if (rc.el) rc.el.style.background = cssColor(argb);
    };
    runHost.getForeColor = function (name) {
      var rc = requireRun(name);
      return rc.foreColor !== 0 ? rc.foreColor : (0xFF16283F | 0);
    };
    runHost.setForeColor = function (name, argb) {
      var rc = requireRun(name);
      rc.foreColor = argb;
      if (rc.input && (rc.def.type === 'TEXTBOX' || rc.def.type === 'COMBO')) {
        rc.input.style.color = cssColor(argb);
      } else if (rc.el) {
        rc.el.style.color = cssColor(argb);
      }
      rc.itemEls.forEach(function (item, i) {
        if (item) paintListItem(rc, item, i);
      });
    };
    runHost.itemsAdd = function (name, item) {
      var rc = requireList(name);
      rc.items.push(item);
      if (rc.def.type === 'LIST' && rc.el) {
        rc.el.appendChild(listItemView(rc, rc.items.length - 1));
      }
    };
    runHost.itemsClear = function (name) {
      var rc = requireList(name);
      rc.items = [];
      rc.selectedIndex = -1;
      if (rc.def.type === 'LIST' && rc.el) {
        rc.el.innerHTML = '';
        rc.itemEls = [];
      }
    };
    runHost.getItemsCount = function (name) { return requireList(name).items.length; };
    runHost.getSelectedIndex = function (name) {
      return requireList(name).selectedIndex;
    };
    runHost.setSelectedIndex = function (name, index) {
      var rc = requireList(name);
      if (index < -1 || index >= rc.items.length) {
        throw new HostException(
          'رقم العنصر ' + index + ' خارج حدود القائمة ' + rc.def.name +
          ' (عدد عناصرها ' + rc.items.length + ').');
      }
      setRunSelectedIndex(rc, index);
    };
    runHost.getSelectedItem = function (name) {
      var rc = requireList(name);
      if (rc.selectedIndex >= 0 && rc.selectedIndex < rc.items.length) {
        return rc.items[rc.selectedIndex];
      }
      return null;
    };
    runHost.setSelectedItem = function (name, item) {
      var rc = requireList(name);
      var found = -1;
      for (var i = 0; i < rc.items.length; i++) {
        if (rc.items[i].toLowerCase() === item.toLowerCase()) { found = i; break; }
      }
      if (rc.def.type === 'COMBO' && found < 0) {
        rc.selectedIndex = -1;
        rc.text = item;
        if (rc.input) rc.input.value = item;
      } else {
        setRunSelectedIndex(rc, found);
      }
    };
    runHost.getEnabled = function (name) { return requireRun(name).enabled; };
    runHost.setEnabled = function (name, value) {
      var rc = requireRun(name);
      rc.enabled = value;
      if (rc.el) {
        rc.el.classList.toggle('vb-disabled', !value);
        if ('disabled' in rc.el) rc.el.disabled = !value;
        if (rc.input) rc.input.disabled = !value;
        if (rc.arrowEl) rc.arrowEl.disabled = !value;
      }
    };
    runHost.getVisible = function (name) { return requireRun(name).visible; };
    runHost.setVisible = function (name, value) {
      var rc = requireRun(name);
      rc.visible = value;
      if (rc.el) rc.el.style.display = value ? '' : 'none';
    };
    runHost.getFormText = function () { return R.formTitle; };
    runHost.setFormText = function (value) {
      R.formTitle = value;
      if (refs.runTitle) refs.runTitle.textContent = value;
    };
    runHost.getFormBackColor = function () {
      return R.formBackColor !== 0 ? R.formBackColor : (0xFFFFFFFF | 0);
    };
    runHost.setFormBackColor = function (argb) {
      R.formBackColor = argb;
      if (refs.runBody) refs.runBody.style.background = cssColor(argb);
    };
    runHost.getFormForeColor = function () {
      return R.formForeColor !== 0 ? R.formForeColor : (0xFF16283F | 0);
    };
    runHost.setFormForeColor = function (argb) {
      R.formForeColor = argb;
      if (refs.runTitle) refs.runTitle.style.color = cssColor(argb);
    };
    runHost.showMessage = function (message, title) {
      R.pendingMessages.push([message, title]);
    };
    runHost.onFormClose = function () { R.closeRequested = true; };

    /* ---------- بدء النسخة ---------- */
    load();
    if (S.controls.length) {
      S.selected = S.controls[0];
      S.codeTarget = S.controls[0];
    }
    container.innerHTML = '';
    container.appendChild(root);
    render();

    return {
      destroy: function () {
        destroyed = true;
        if (toastTimer) clearTimeout(toastTimer);
        if (root.parentNode) root.parentNode.removeChild(root);
      },
      /* للاختبار/التكامل: حالة التصميم الحالية (نسخة) */
      getState: function () {
        return JSON.parse(JSON.stringify({
          formTitle: S.formTitle, formBackColor: S.formBackColor,
          formCode: S.formCode, mode: S.mode,
          controls: S.controls
        }));
      }
    };
  }

  /* ================================================================
   * الواجهة العامة
   * ================================================================ */
  var VbApp = {
    /*
     * يبني محرر Visual Basic التعليمي داخل العنصر المعطى
     * (عنصر DOM أو محدد CSS). يرجع { destroy(), getState() }.
     */
    mount: function (el) {
      var container = typeof el === 'string'
        ? document.querySelector(el) : el;
      if (!container) throw new Error('VbApp.mount: العنصر غير موجود.');
      injectCss();
      return createApp(container);
    },
    /* المفسّر وحده (للاختبار أو الاستعمال المستقل) */
    interpreter: {
      run: runVb,
      MapHost: MapHost,
      BaseHost: BaseHost,
      HostException: HostException
    }
  };

  if (typeof window !== 'undefined') window.VbApp = VbApp;
  if (typeof module !== 'undefined' && module.exports) module.exports = VbApp;
})();
