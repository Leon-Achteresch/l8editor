use super::*;

fn ended(name: &str, text: &str) -> String {
    let error = fx().err(text);
    assert_eq!(fx().num("1 + 1", 0.0), 2.0, "{name}");
    error
}

const OUTGROWING: &[(&str, &str)] = &[
    ("sum", "var s = 'x'; for (var i = 0; i < 60; i++) s += s; s.length"),
    ("template", "var s = 'x'; for (var i = 0; i < 60; i++) s = `${s}${s}`; s.length"),
    ("raw template", "var s = 'x'; for (var i = 0; i < 60; i++) s = String.raw`${s}${s}`; s.length"),
    ("nested template", "var s = 'x'; for (var i = 0; i < 60; i++) s = `${`${s + s}`}`; s.length"),
    ("eval", "var s = 'x'; for (var i = 0; i < 60; i++) s = eval('s + s'); s.length"),
    ("function", "var f = new Function('s', 'return s + s'), s = 'x'; for (var i = 0; i < 60; i++) s = f(s); s.length"),
    ("concat", "var s = 'x'; for (var i = 0; i < 60; i++) s = s.concat(s); s.length"),
    ("repeat", "'xxxxxxxx'.repeat(500000).repeat(900).length"),
    ("pad", "'x'.padStart(4000000000).length"),
    ("replace", "var s = 'xy'; for (var i = 0; i < 60; i++) s = s.replace(/x/g, '$&$&$`'); s.length"),
    ("text arrays", "var a = ['x']; for (var i = 0; i < 60; i++) a = a + a; a[0].length"),
    ("array concat", "var a = [1]; for (var i = 0; i < 60; i++) a = a.concat(a); a.length"),
    ("push", "var a = [1]; for (var i = 0; i < 60; i++) a.push.apply(a, a); a.length"),
    ("fill", "new Array(4000000000).fill(0).length"),
    ("from", "Array.from({ length: 4000000000 }).length"),
    ("join", "var a = ['x'.repeat(100000)]; for (var i = 0; i < 40; i++) a = [a, a]; String(a).length"),
    ("local text", "var a = ['x'.repeat(100000)]; for (var i = 0; i < 40; i++) a = [a, a]; a.toLocaleString().length"),
    ("buffers", "var a = []; for (var i = 0; i < 999999; i++) a.push(new Float64Array(1000000)); a.length"),
    ("caught", "var s = 'x'; for (var i = 0; i < 90; i++) try { s += s; } catch (e) { } s.length"),
    ("caught template", "var s = 'x'; for (var i = 0; i < 90; i++) try { s = `${s}${s}`; } catch (e) { } s.length"),
    ("caught replace", "var s = 'xy'; for (var i = 0; i < 90; i++) try { s = s.replace(/x/g, '$&$&$`'); } catch (e) { } s.length"),
    ("caught list", "var a = [1]; for (var i = 0; i < 90; i++) try { a = a.concat(a); } catch (e) { } a.length"),
];

#[test]
fn values_that_outgrow_the_memory_end_with_an_error_and_the_next_expression_works() {
    for (name, text) in OUTGROWING {
        let error = ended(name, text);
        assert!(error.contains("uses too much memory") || error.contains("takes too long"), "{name}: {error}");
    }
}

#[test]
fn an_expression_ends_with_an_error_wherever_its_time_runs_out_even_if_it_catches_errors() {
    for limit in [1, 5, 25, 100] {
        crate::runtime::TIME_LIMIT.with(|time| time.set(std::time::Duration::from_millis(limit)));
        for (name, text) in OUTGROWING {
            let error = fx().err(text);
            assert!(error.contains("uses too much memory") || error.contains("takes too long"), "{name} after {limit} ms: {error}");
        }
    }
}

#[test]
fn values_that_grow_for_too_long_end_with_an_error() {
    for (name, text) in [
        ("json", "var a = ['x'.repeat(100000)]; for (var i = 0; i < 40; i++) a = [a, a]; JSON.stringify(a).length"),
        ("spread", "var a = [1]; for (var i = 0; i < 60; i++) a = [...a, ...a]; a.length"),
        (
            "generator",
            "function* h() { for (var i = 0; i < 999999; i++) yield i; } function* g() { for (var i = 0; i < 999999; i++) yield* h(); } var [...r] = g(); r.length",
        ),
        ("objects", "var a = []; function f() { for (var i = 0; i < 999999; i++) a.push({ x: i }); } for (var j = 0; j < 999999; j++) f(); a.length"),
        ("map", "var m = new Map(); function f(k) { for (var i = 0; i < 999999; i++) m.set(k + '_' + i, i); } for (var j = 0; j < 999999; j++) f(j); m.size"),
        ("large numbers", "var n = 3n; for (var i = 0; i < 60; i++) n *= n; 1"),
    ] {
        let error = ended(name, text);
        assert!(["uses too much memory", "takes too long", "too large"].iter().any(|end| error.contains(end)), "{name}: {error}");
    }
}

#[test]
fn a_value_kept_between_evaluations_cannot_grow_without_end() {
    let f = fx();
    for _ in 0..200 {
        assert_eq!(f.num("if (typeof kept === 'undefined') kept = []; kept.push('x'.repeat(1000).repeat(4000)); 1", 0.0), 1.0);
    }
}

#[test]
fn ordinary_texts_and_lists_keep_their_results() {
    crate::runtime::TIME_LIMIT.with(|limit| limit.set(std::time::Duration::from_secs(120)));
    let f = fx();
    for (text, wanted) in [
        ("var n = 3; `${n + 1} von ${time * 0} ${[1, 2].map(function (x) { return x * 2; })}`", "4 von 0 2,4"),
        ("`a${`b${'}'}`}c`", "ab}c"),
        ("`${1, 2}`", "2"),
        ("'Hallo Welt'.replace(/(\\w+) (\\w+)/, '$2, $1!')", "Welt, Hallo!"),
        ("'aXbXc'.replaceAll('X', '-')", "a-b-c"),
        ("'abc'.replace(/b/, function (m, at) { return m.toUpperCase() + at; })", "aB1c"),
        ("'a,b'.split(',').reverse().join('+')", "b+a"),
        ("[1, null, undefined, [2, 3]].join()", "1,,,2,3"),
        ("[1, 2].join('')", "12"),
        ("Array.prototype.join.call({ length: 2, 0: 'x', 1: 'y' }, '/')", "x/y"),
        ("[1.5, 2].toLocaleString()", "1.5, 2"),
        ("[...[1, 2], ...'ab', ...new Set([3])].join('')", "12ab3"),
        ("var out = ''; for (var x of [1, 2, 3]) out += x; out", "123"),
        ("var [a, ...rest] = [1, 2, 3]; rest.join('')", "23"),
        ("Math.max.apply(null, [3, 9, 4]) + ''", "9"),
        ("Array.from({ length: 3 }, function (_, i) { return i * 2; }).join(' ')", "0 2 4"),
        ("Array.from(new Map([[1, 2]])).join()", "1,2"),
        ("'7'.padStart(3, '0') + 'x'.repeat(2) + 'y'.concat('z', 1)", "007xxyz1"),
        ("var b = new Float32Array([1, 2]); b[1] + ' ' + b.length + ' ' + (b instanceof Float32Array) + ' ' + Float32Array.BYTES_PER_ELEMENT", "2 2 true 4"),
        ("new Uint8Array(new ArrayBuffer(4)).length + ''", "4"),
        ("String(2n * 3n)", "6"),
        ("['a', 'b'] + 'c'", "a,bc"),
        ("var name = \"L'Oreal\"; `${name.replace(/'/g, \"\")} GmbH`", "LOreal GmbH"),
        ("`${'a}b'.replace(/}/g, '')}|${'x`y'.replace(/`/g, '')}|${/* } don't */ 1}|${'q\"'.replace(/\"/g, '')}`", "ab|xy|1|q"),
        ("`${{ a: 1 }.a}${(function () { return `${2}`; })()}`", "12"),
        ("function f(n){return`Hallo ${n}`} f(1)", "Hallo 1"),
        ("function g(n){if(n)return-n;else return`${n}+`} g(2) + g(0)", "-20+"),
        ("var m = 2; `${ {1:'Jan',2:'Feb'}[m] + '.' }`", "Feb."),
        ("String.raw`a\\\\n${1 + 1}`", "a\\\\n2"),
        ("function tag(parts, x) { return parts.length + x; } tag`a${3}b`", "5"),
        ("var a = [1, 1], i = 0; a[i++] += 1; i + ' ' + a", "1 2,1"),
        ("new Function('a', 'var i = 0; a[i++] += 1; return i')([1, 1]) + ''", "1"),
        ("eval('1' + ' + 1'.repeat(40)) + ''", "41"),
        ("var a = [1]; a.push(a); a.join()", "1,"),
        ("Array.prototype[Symbol.iterator] === Array.prototype.values ? 'same' : 'other'", "same"),
        ("Object.keys(Array.prototype).length + Object.keys(String.prototype).length + ''", "0"),
    ] {
        assert_eq!(f.text(text, 0.0), wanted, "{text}");
    }
    for (text, wanted) in [
        (
            "var a = Array.from({ length: 4000 }, function (_, i) { return i; }), n = 0; for (var i = 0; i < 4000; i++) n += a.slice(i, i + 10).length; n",
            39_955.0,
        ),
        ("var a = Array.from({ length: 5000 }, function (_, i) { return i; }), n = 0; while (a.length) n += a.splice(a.length >> 1, 1)[0]; n", 12_497_500.0),
        ("var a = []; for (var i = 0; i < 1500; i++) a = [...a, i]; a.length", 1_500.0),
        ("var csv = 'a,b\\n'.repeat(2400), n = 0; for (var i = 0; i < 2400; i++) n += csv.split('\\n')[i].length; n", 7_200.0),
        ("var s = ''; for (var i = 0; i < 8000; i++) s += 'Eine Zeile mit rund vierzig Buchstaben.\\n'; s.length", 320_000.0),
        ("var s = 'y'.repeat(100), n = 0; for (var i = 0; i < 20000; i++) n += s.replace('x', 'z').length; n", 2_000_000.0),
    ] {
        assert_eq!(f.num(text, 0.0), wanted, "{text}");
    }
    let long = "var s = ''; for (var i = 0; i < 3000; i++) s += 'word ' + i + ' '; s.replace(/(\\d+)/g, '<$1>').length";
    assert_eq!(f.num(long, 0.0), 34_890.0);
}

#[test]
fn objects_in_a_calculation_keep_their_value() {
    let f = fx();
    for (code, wanted) in [
        ("true ? {de:'Ja', en:'Yes'}['de'] + '!' : ''", "Ja!"),
        ("false ? 1 : {de:'Ja'}['de'] + '!'", "Ja!"),
        ("2 * {a:3}.a + 1", "7"),
        ("9 - {a:3}.a + 1", "7"),
        ("-{a:3}.a + 1", "-2"),
        ("typeof {a:3}.a + '!'", "number!"),
        ("('a' in {a:1}) + '!'", "true!"),
        ("{a:{b:2}.b + 1}.a + '!'", "3!"),
        ("[{a:1}.a + 1, {a:2}.a + 1].join('-')", "2-3"),
        ("Math.max({a:1}.a + 1, {a:2}.a + 1)", "3"),
        ("[1,2].map(n => { return {a:n}.a + 1 }).join()", "2,3"),
        ("[1,2].map(n => ({a:n}.a + 1)).join()", "2,3"),
        ("(function () { switch (1) { case 1: { var x = {a:4}.a + 1 } } return x + 1 })()", "6"),
        ("(function () { var o = {f() { return 1 + 1 }, get g() { return 2 + 1 }}; return o.f() + o.g })()", "5"),
        ("(() => { out: { var y = 1 + 1; break out } return y + 1 })()", "3"),
        ("{a:'x'}\n['a'] + 'y'", "xy"),
    ] {
        let template = format!("`${{{code}}}`");
        assert_eq!(f.text(&template, 0.0), wanted, "{template}");
        if !code.contains('\n') {
            let plain = format!("var out = {code}; out + ''");
            assert_eq!(f.text(&plain, 0.0), wanted, "{plain}");
            let inner = format!("eval({:?})", format!("var out = {code}; out + ''"));
            assert_eq!(f.text(&inner, 0.0), wanted, "{inner}");
        }
    }
    assert_eq!(f.pos("var o = {x: 5}\n[o.x * 2, 10] + value", 0.0), f.pos("[10, 10] + value", 0.0));
    assert_eq!(f.num("var o = {x: 5}\n-o.x + 1", 0.0), -4.0);
}
