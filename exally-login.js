/* exally-login.js — Exally 共通のログイン画面
 * ==================================================================
 * 全アプリ（売上管理・代行請求・給料明細…）で同じ見た目・同じ言い方にするための部品。
 * 画面の作りも文言もここが一次情報＝各アプリに書き写さない。
 *
 * 使い方:
 *   <script src="exally-login.js"></script>
 *   var LOGIN = ExallyLogin.mount({
 *     app: "売上管理",          // カードに出すアプリ名
 *     brand: "Castally",        // 製品名（省くと Exally）
 *     brandSub: "",             // 製品名の右の小さい字（省くと エクサリー）
 *     logo: "/icons/logo.png",  // 文字入りのロゴ画像（あれば文字の代わりに出す）
 *     sb: SB,                   // supabase クライアント
 *     onLogin: function (user) {…}, // ログインできたら呼ばれる
 *   });
 *
 * ★色は、置いたページが :root に --c-* を決めていれば、それに合わせる。
 *   決めていないページでは今までの緑のまま（＝他のアプリの見た目は変わらない）。
 *   LOGIN.show();  // ログイン画面を出す
 *   LOGIN.hide();  // 閉じる
 *
 * 出す要素のid（テストや他アプリからも触れるよう固定）:
 *   #loginOv / #loginEmail / #loginPass / #loginErr / #btnLogin / #btnSignup
 */
(function (root) {
  "use strict";

  var CSS_ID = "exally-login-css";
  var CSS = [
    ".login-ov{position:fixed;inset:0;background:var(--c-bg,#eef7f1);z-index:400;display:none;",
    "align-items:center;justify-content:center;overflow:auto;",
    "padding:24px 18px calc(24px + env(safe-area-inset-bottom));}",
    ".login-ov.open{display:flex;}",
    ".login-card{width:100%;max-width:380px;background:var(--c-card,#ffffff);border:1px solid var(--c-line,#d4eae0);",
    "border-radius:20px;box-shadow:0 6px 22px rgba(30,80,46,.10);padding:26px 20px 22px;",
    "text-align:center;box-sizing:border-box;}",
    ".login-logo{font-family:'DM Mono',ui-monospace,monospace;font-size:27px;letter-spacing:2px;",
    "color:var(--c-hd-logo,#52b788);}",
    ".login-logo span{font-family:'Noto Sans JP',sans-serif;font-size:11px;letter-spacing:1px;",
    "color:var(--c-label,#7aa08c);margin-left:6px;}",
    ".login-title{font-size:15px;font-weight:700;color:var(--c-text,#2f5d45);margin:10px 0 2px;}",
    ".login-sub{font-size:12px;color:var(--c-label,#7aa08c);margin-bottom:16px;}",
    ".login-inp{width:100%;box-sizing:border-box;font-size:16px;padding:13px 14px;",
    "border:1.5px solid var(--c-line,#d4eae0);border-radius:12px;background:var(--c-card,#ffffff);color:var(--c-text,#24422f);",
    "margin-bottom:10px;font-family:inherit;outline:none;-webkit-appearance:none;}",
    ".login-inp:focus{border-color:var(--c-accent,#52b788);}",
    ".login-err{min-height:18px;font-size:12px;color:var(--c-danger,#c0392b);margin-bottom:6px;white-space:pre-wrap;}",
    /* ログインと新規登録の間の案内。近い方（新規登録）に付いて見えるよう上を空けて下は詰める */
    ".login-mid{font-size:11.5px;color:var(--c-label,#7aa08c);line-height:1.9;margin:16px 0 7px;word-break:keep-all;}",
    ".login-who{font-size:15px;font-weight:700;color:var(--c-text,#2f5d45);margin:0 0 14px;white-space:pre-wrap;overflow-wrap:anywhere;}",
    ".login-note{font-size:11px;color:var(--c-label,#7aa08c);line-height:1.7;margin-top:14px;}",
    ".login-forgot{display:inline-block;margin-top:12px;font-size:11.5px;color:var(--c-flabel,#3d6b53);",
    "background:none;border:none;padding:4px 6px;text-decoration:underline;cursor:pointer;",
    "font-family:inherit;}",
    ".login-btn{width:100%;box-sizing:border-box;font-family:inherit;font-size:14px;",
    "font-weight:700;padding:14px 16px;border-radius:14px;cursor:pointer;border:1px solid transparent;}",
    ".login-btn-main{background:var(--c-btn,#2f8f5b);color:var(--c-btn-t,#ffffff);border:2px solid var(--c-btn-line,#2f8f5b);}",
    ".login-btn-sub{background:var(--c-btn2,#eef7f1);color:var(--c-btn2-t,#2f8f5b);border:1.5px solid var(--c-btn2-line,#d4eae0);}",
    ".login-btn:disabled{opacity:.55;}",
    // 文字入りのロゴ画像（渡されたときだけ出す）。潰れないよう高さで決める。
    ".login-mark{display:block;margin:0 auto 2px;height:82px;width:auto;",
    "border-radius:18px;}",
  ].join("");

  function injectCss() {
    if (document.getElementById(CSS_ID)) return;
    var st = document.createElement("style");
    st.id = CSS_ID;
    st.textContent = CSS;
    document.head.appendChild(st);
  }

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // 出す言葉は全アプリ共通。生のエラー文をそのまま見せない。
  function friendly(e) {
    var m = String((e && e.message) || e || "");
    if (/Invalid login credentials/i.test(m)) return "メールかパスワードが違います";
    if (/User already registered/i.test(m))
      return "そのメールはもう登録されています。ログインしてください";
    if (/Password should be at least/i.test(m)) return "パスワードは6文字以上にしてください";
    if (/Email not confirmed/i.test(m))
      return "メールの確認がまだです。届いたメールを開いてください";
    if (/Failed to fetch|NetworkError|fetch failed/i.test(m))
      return "つながりませんでした。電波を確かめてください";
    // 短い間に何度も押したときの断り（あと何秒かは向こうが教えてくれる）
    var wait = m.match(/after (\d+) seconds?/i);
    if (wait) return "送ったばかりです。あと" + wait[1] + "秒たってから、もう一度押してください";
    if (/rate limit|too many requests|only request this/i.test(m))
      return "短い間に何度も試しました。少し待ってから、もう一度やってください";
    if (/Unable to validate email|invalid format/i.test(m)) return "メールアドレスの形が違います";
    if (/expired|invalid.*(token|otp)/i.test(m))
      return "リンクの期限が切れています。もう一度「パスワードを忘れた」を押してください";
    /* ★最後の砦：ひらがな・カタカナ・漢字が1文字も無い言い方は、そのまま画面に出さない。
         向こうの言葉は英語で増えていくので、知らない物が出るたびに
         店の人が読めない画面になる（実機に出た：
         "For security purposes, you can only request this after 53 seconds."）。 */
    if (!/[぀-ヿ一-鿿]/.test(m))
      return "うまくいきませんでした。少し待ってから、もう一度やってみてください";
    return m;
  }

  /* ★「パスワードを作り直す」メールのリンクは、ここ（読み込んだ瞬間）で控えて URL から外す★
       画面が createClient を呼ぶより前＝supabase にリンクを読ませない。
       読ませると、リンクの人がこの端末に勝手にログインして、今入っている人を押し出す。
       決める時は「リンクの券」で直に送る（putPassword）＝今入っている人には触らない。
         券が在る（#access_token と、type=recovery か自分の目印）＝決める札を出す
         #error・券の無い目印                                  ＝使えないリンク
       券はこのタブの sessionStorage に置く（読み直しても続く。置けない台では続かないだけ）。 */
  var RESET_MARK = "pwreset=1";
  var K_TICKET = "exally_pwreset_v1";
  var K_END = "exally_pwreset_end_v1";
  var MSG_OK = "パスワードを決めました。";
  var MSG_DEAD = "このリンクは使えません（期限が切れたか、もう使ったリンクです）。";
  var ticket = null; // { t: 券, at: 受け取った時刻, life: 使える秒 }
  var ended = null; // 終わり方 { kind: "ok"|"dead"|"link", email, sub }（だれが入っているか分かるまで残す）
  var panel = false; // 終わりの知らせを出している間

  function keep(k, v) {
    try {
      sessionStorage.setItem(k, JSON.stringify(v));
      return true;
    } catch {
      return false;
    }
  }
  function kept(k) {
    try {
      return JSON.parse(sessionStorage.getItem(k) || "null");
    } catch {
      return null;
    }
  }
  function drop(k) {
    try {
      sessionStorage.removeItem(k);
    } catch {
      /* 使えない台には、もともと置けていない */
    }
  }
  // 券の中身（だれの券か）。見せるためだけに読む。本物かどうかは倉庫が決める。
  function claimsOf(t) {
    try {
      var bin = atob(String(t).split(".")[1].replace(/-/g, "+").replace(/_/g, "/"));
      var bytes = Uint8Array.from(bin, function (c) {
        return c.charCodeAt(0);
      });
      var o = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) || {};
      return {
        email: typeof o.email === "string" ? o.email : "",
        sub: typeof o.sub === "string" ? o.sub : "",
      };
    } catch {
      return { email: "", sub: "" };
    }
  }
  function readLink() {
    ended = kept(K_END);
    var h = new URLSearchParams(String(location.hash || "").slice(1));
    var rest = String(location.search || "")
      .slice(1)
      .split("&")
      .filter(Boolean);
    var marked = rest.indexOf(RESET_MARK) >= 0;
    var recovery = marked || h.get("type") === "recovery";
    var token = recovery ? h.get("access_token") : "";
    var bad = h.has("error") || h.has("error_code") || h.has("error_description");
    if (recovery || bad) {
      rest = rest.filter(function (x) {
        return x !== RESET_MARK;
      });
      history.replaceState(null, "", location.pathname + (rest.length ? "?" + rest.join("&") : ""));
    }
    if (token) {
      ticket = { t: token, at: Date.now(), life: +h.get("expires_in") || 3600 };
      keep(K_TICKET, ticket);
      ended = null;
      drop(K_END);
    } else if (recovery || bad) {
      drop(K_TICKET);
      ended = { kind: "link" };
      keep(K_END, ended);
    } else {
      ticket = kept(K_TICKET);
      // 何日も後に開き直したタブで、切れた券の札が塞がないように
      if (ticket && !(Math.abs(Date.now() - ticket.at) < ticket.life * 1000)) {
        ticket = null;
        drop(K_TICKET);
        ended = { kind: "link" };
        keep(K_END, ended);
      }
    }
  }
  try {
    readLink();
  } catch {
    /* 読めなければ、ふつうのログイン */
  }
  function clearEnd() {
    ended = null;
    drop(K_END);
  }
  /* だれかのログインが、この端末に残っているか。
       電波や倉庫の都合で確かめ直せない時、supabase は「だれも居ない」と同じ形で返すが、
       切断と 500 番台では残した物を消さない（本当に切れた時は、自分で消す）＝それで見分ける。
       ただし 429・403・408 で断られた時は supabase が消す＝ここでは見分けられない（だれも居ない扱い）。 */
  function someoneLeft() {
    try {
      return Object.keys(localStorage).some(function (k) {
        return /^sb-.+-auth-token$/.test(k);
      });
    } catch {
      return false;
    }
  }
  // 札か、終わりの知らせを出している間（この間は、画面の側で閉じない）
  function isRecovery() {
    return !!ticket || panel;
  }

  // ★リンクの券で、その人のパスワードだけを変える（supabase のログインは通さない）
  async function putPassword(token, pw) {
    var ac = new AbortController();
    var timer = setTimeout(function () {
      ac.abort();
    }, 30000);
    try {
      var r = await fetch(root.SUPA.url + "/auth/v1/user", {
        method: "PUT",
        headers: {
          apikey: root.SUPA.key,
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ password: pw }),
        signal: ac.signal,
      });
      if (r.ok) return { kind: "ok" };
      if (r.status === 401 || r.status === 403) return { kind: "dead" };
      if (r.status === 429 || r.status >= 500) return { kind: "retry" };
      var j = (await r.json().catch(function () {})) || {};
      // 返事だけ届かず、もう一度押した時（もうその字に変わっている）
      if (r.status === 422 && (j.error_code || j.code) === "same_password") return { kind: "ok" };
      return { kind: "ng", error: { message: j.msg || j.message || "" } };
    } catch {
      return { kind: "retry" };
    } finally {
      clearTimeout(timer);
    }
  }

  function mount(opt) {
    var o = opt || {};
    var sb = o.sb;
    injectCss();

    var ov = document.getElementById("loginOv");
    if (!ov) {
      ov = document.createElement("div");
      ov.className = "login-ov";
      ov.id = "loginOv";
      document.body.appendChild(ov);
    }
    ov.innerHTML =
      '<div class="login-card">' +
      // 製品名。渡されなければ今までどおり Exally（他のアプリは1文字も変わらない）
      (o.logo
        ? '<img class="login-mark" src="' +
          esc(o.logo) +
          '" alt="' +
          esc(o.brand || "Exally") +
          '">'
        : '<div class="login-logo">' +
          esc(o.brand || "Exally") +
          (o.brandSub === "" ? "" : " <span>" + esc(o.brandSub || "エクサリー") + "</span>") +
          "</div>") +
      '<div class="login-title">' +
      esc(o.app || "") +
      "</div>" +
      '<div id="loginMain">' +
      '<div class="login-sub">メールでログイン</div>' +
      '<input class="login-inp" id="loginEmail" type="email" inputmode="email" ' +
      'autocomplete="email" placeholder="メールアドレス">' +
      '<input class="login-inp" id="loginPass" type="password" ' +
      'autocomplete="current-password" placeholder="パスワード（6文字以上）">' +
      '<div class="login-err" id="loginErr"></div>' +
      '<button class="login-btn login-btn-main" type="button" id="btnLogin">ログイン</button>' +
      // 折り返しの位置は自分で決める（機種任せだと語の途中で割れる）
      '<div class="login-mid">はじめての方は、メールとパスワードを<br>' +
      "入力してから新規登録ボタンを押して下さい</div>" +
      '<button class="login-btn login-btn-sub" type="button" id="btnSignup">新規登録</button>' +
      // パスワードを忘れた人の逃げ道（これが無いと、その店は自分の売上に二度と入れない）
      (sb && sb.auth && sb.auth.resetPasswordForEmail
        ? '<div><button class="login-forgot" type="button" id="btnForgot">パスワードを忘れた</button></div>'
        : "") +
      '<div class="login-note">' +
      esc(o.note || "一度ログインすれば、次からは自動で入れます。") +
      "</div>" +
      "</div>" +
      // ★メールのリンクから来た人が、新しいパスワードを決める所
      '<div id="loginReset" style="display:none">' +
      '<div class="login-sub">新しいパスワードを決めてください</div>' +
      '<div class="login-who" id="loginWho"></div>' +
      '<input class="login-inp" id="loginNew" type="password" ' +
      'autocomplete="new-password" placeholder="新しいパスワード（6文字以上）">' +
      '<div class="login-err" id="loginResetErr"></div>' +
      '<button class="login-btn login-btn-main" type="button" id="btnNewPass">' +
      "このパスワードにする</button>" +
      '<div><button class="login-forgot" type="button" id="btnResetQuit">やめる</button></div>' +
      "</div>" +
      '<div id="loginDone" style="display:none">' +
      '<div class="login-who" id="loginDoneMsg"></div>' +
      '<button class="login-btn login-btn-main" type="button" id="btnDone">とじる</button>' +
      '<div><button class="login-forgot" type="button" id="btnStay">とじる</button></div>' +
      "</div>" +
      "</div>";

    var $ = function (id) {
      return document.getElementById(id);
    };
    function err(msg) {
      $("loginErr").textContent = msg || "";
      $("loginErr").style.color = "";
    }
    function busy(on) {
      $("btnLogin").disabled = on;
      $("btnSignup").disabled = on;
    }
    function ok(user) {
      err("");
      $("loginPass").value = "";
      clearEnd();
      hide();
      if (o.onLogin) o.onLogin(user);
    }
    function show() {
      ov.classList.add("open");
    }
    function hide() {
      ov.classList.remove("open");
    }

    async function login() {
      var email = $("loginEmail").value.trim();
      var pass = $("loginPass").value;
      if (!email || !pass) {
        err("メールとパスワードを入れてください");
        return;
      }
      err("");
      busy(true);
      var r = await sb.auth.signInWithPassword({ email: email, password: pass });
      busy(false);
      if (r.error) {
        err(friendly(r.error));
        return;
      }
      ok(r.data.user);
    }

    async function signup() {
      var email = $("loginEmail").value.trim();
      var pass = $("loginPass").value;
      if (!email || pass.length < 6) {
        err("メールと、6文字以上のパスワードを入れてください");
        return;
      }
      err("");
      busy(true);
      var r = await sb.auth.signUp({ email: email, password: pass });
      if (r.error) {
        busy(false);
        err(friendly(r.error));
        return;
      }
      // メール確認オフのときは、登録の直後にそのまま入れる
      if (r.data.session) {
        busy(false);
        ok(r.data.user);
        return;
      }
      var li = await sb.auth.signInWithPassword({ email: email, password: pass });
      busy(false);
      if (li.error) {
        err("登録できました。そのままログインしてください");
        return;
      }
      ok(li.data.user);
    }

    async function forgot() {
      var email = $("loginEmail").value.trim();
      if (!email) {
        err("メールアドレスを入れてから押してください");
        return;
      }
      err("");
      busy(true);
      // ★戻り先に自分で目印を付ける（戻り方が版によって違っても拾えるように）
      var back = location.origin + location.pathname + "?" + RESET_MARK;
      var r = await sb.auth.resetPasswordForEmail(email, { redirectTo: back });
      busy(false);
      if (r && r.error) {
        err(friendly(r.error));
        return;
      }
      err("");
      $("loginErr").textContent =
        "パスワードを作り直すメールを送りました。届いたメールを開いてください";
    }

    // 出す物を切り替える（login＝ふだん ／ reset＝決める札 ／ done＝終わりの知らせ）
    function view(name) {
      $("loginMain").style.display = name === "login" ? "" : "none";
      $("loginReset").style.display = name === "reset" ? "" : "none";
      $("loginDone").style.display = name === "done" ? "" : "none";
    }
    // ★新しいパスワードを決める（メールのリンクから来た人だけ）
    var sending = false;
    function hold(on) {
      sending = on;
      $("btnNewPass").disabled = on;
      $("btnResetQuit").disabled = on;
    }
    async function setNewPass() {
      if (sending || !ticket) return;
      var pw = $("loginNew").value;
      if (!pw || pw.length < 6) {
        $("loginResetErr").textContent = "6文字以上で決めてください";
        return;
      }
      $("loginResetErr").textContent = "";
      hold(true);
      var r = await putPassword(ticket.t, pw);
      if (r.kind === "ok" || r.kind === "dead") {
        finish(r.kind);
        return;
      }
      hold(false);
      $("loginResetErr").textContent =
        r.kind === "retry"
          ? "つながりませんでした。少し待ってから、もう一度押してください"
          : friendly(r.error);
    }
    /* ★終わったら必ず読み直す★ 札の間に別のタブで人が替わっていても、
         前の人の控えを抱えたままログインへ進まない（データを混ぜない）。 */
    function finish(kind) {
      var c = claimsOf(ticket.t);
      ticket = null;
      drop(K_TICKET);
      $("loginNew").value = "";
      if (keep(K_END, { kind: kind, email: c.email, sub: c.sub })) {
        location.reload();
        return;
      }
      // 控えを置けない台：その場で伝えて、押したら読み直す
      done(kind === "ok" ? MSG_OK + "\n新しいパスワードで入ってください" : MSG_DEAD, function () {
        location.reload();
      });
    }
    // stay＝もう1つの釦［とじる］（要る時だけ）
    function done(msg, next, label, stay) {
      panel = true;
      $("loginDoneMsg").textContent = msg;
      $("btnDone").textContent = label || "とじる";
      $("btnDone").onclick = next;
      $("btnStay").style.display = stay ? "" : "none";
      $("btnStay").onclick = stay || null;
      view("done");
      show();
    }
    function closeDone() {
      panel = false;
      view("login");
      hide();
    }
    /* 起動の時、入っている人（user・居なければ null）を渡して画面が訊く。
         true＝ログイン欄を出す（だれも居ない／決めた本人＝新しいパスワードで入り直す）
         false＝出さない。user が居ればそのまま入る（別の人なら知らせも出す）。
                居なければ、だれか残っているのに確かめられない＝知らせだけ出して止まる。
                ★ここでログイン欄を出すと、別の人が入った時に、
                  残っている人の送れていない売上がこの端末から消える★ */
    function afterReset(user) {
      var e = ended;
      if (e && !user && someoneLeft()) {
        done(
          (e.kind === "ok" ? MSG_OK : MSG_DEAD) +
            "\nつながらないため、この端末に入っている人を確かめられません。少し待ってから、開き直してください",
          function () {
            location.reload();
          },
          "開き直す",
          function () {
            say("");
            $("loginEmail").value = "";
            closeDone();
            if (o.onStay) o.onStay();
          }
        );
        return false;
      }
      clearEnd();
      if (!user) return true;
      if (!e) return false;
      if (e.kind === "ok" && e.sub && e.sub === user.id) return true;
      say("");
      $("loginEmail").value = "";
      if (e.kind === "link") return false;
      done(
        (e.kind === "ok" ? (e.email ? e.email + " の" : "") + MSG_OK : MSG_DEAD) +
          "\nこの端末には " +
          (user.email || "別の人") +
          " が入っています。別の人で入るときは、ログアウトしてから入ってください",
        closeDone
      );
      return false;
    }
    // 良い知らせは、赤でなく本文の色で出す
    function say(msg, good) {
      err(msg);
      $("loginErr").style.color = good ? "var(--c-text,#24422f)" : "";
    }
    $("btnNewPass").onclick = setNewPass;
    $("loginNew").onkeydown = function (ev) {
      if (ev.key === "Enter") setNewPass();
    };
    // 使わない人の抜け道（券を捨てて、ふつうに開き直す）
    $("btnResetQuit").onclick = function () {
      if (sending) return;
      ticket = null;
      drop(K_TICKET);
      location.reload();
    };
    if (ticket) {
      $("loginWho").textContent = claimsOf(ticket.t).email;
      view("reset");
      show();
    } else if (ended && ended.kind === "ok") {
      say(MSG_OK + "\n新しいパスワードで入ってください", true);
      $("loginEmail").value = ended.email || "";
    } else if (ended) {
      say(MSG_DEAD + "\n決め直すときは、メールを入れて「パスワードを忘れた」を押してください");
    }

    $("btnLogin").onclick = login;
    $("btnSignup").onclick = signup;
    if ($("btnForgot")) $("btnForgot").onclick = forgot;
    $("loginPass").onkeydown = function (ev) {
      if (ev.key === "Enter") login();
    };

    return {
      show: show,
      hide: hide,
      error: err,
      el: ov,
      isRecovery: isRecovery,
      afterReset: afterReset,
    };
  }

  root.ExallyLogin = { mount: mount, friendly: friendly, isRecovery: isRecovery };
})(typeof window !== "undefined" ? window : this);
