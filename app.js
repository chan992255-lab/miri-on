/* 미리온 — 시연 웹앱 동작 */
(function () {
  "use strict";

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  /* ---------------------------------------------------------- toast */
  var toastEl = $("#toast");
  var toastTimer = null;
  function toast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove("is-visible"); }, 2200);
  }

  /* ---------------------------------------------------------- mode data */
  var MODES = {
    morning: {
      label: "등교",
      time: "07:30",
      headline: "등교 수요 91명 · 다정고",
      delta: "평일 대비 +24%",
      note: "<strong>07:10</strong>부터 학교 정문과 새롬동 1단지에 셔틀 2대가 미리 대기합니다.",
      demand: [58, 82, 47, 39, 66, 91, 24],
      chips: [
        { text: "NEIS 학사일정 · 기말고사 D-8", accent: true },
        { text: "기상 · 맑음 2°C" },
        { text: "과거 이력 · 월요일 1교시 집중" },
        { text: "학원 일정 0건" }
      ],
      destination: "d2"
    },
    school: {
      label: "하교",
      time: "15:20",
      headline: "하교 수요 88명 · 새롬중",
      delta: "평일 대비 +11%",
      note: "<strong>14:50</strong>부터 학교 정문에 셔틀 2대가 미리 대기합니다.",
      demand: [44, 88, 52, 35, 71, 84, 58],
      chips: [
        { text: "NEIS 학사일정 · 단축수업", accent: true },
        { text: "기상 · 구름 많음 7°C" },
        { text: "과거 이력 · 금요일 조기 귀가" },
        { text: "학원 일정 12건" }
      ],
      destination: "s5"
    },
    academy: {
      label: "학원 하원",
      time: "21:40",
      headline: "학원 하원 수요 96명 · 학원가 입구",
      delta: "평일 대비 +38%",
      note: "<strong>21:10</strong>부터 학원가 입구에 셔틀 2대가 미리 대기합니다.",
      demand: [31, 22, 40, 28, 63, 47, 96],
      chips: [
        { text: "NEIS 학사일정 · 기말고사 D-8", accent: true },
        { text: "기상 · 강수 20% · 3°C" },
        { text: "과거 이력 · 화요일 하원 집중" },
        { text: "학원 일정 31건" }
      ],
      destination: "d4"
    }
  };

  var BAR_STOPS = ["새롬1", "새롬중", "새롬5", "BRT", "다정2", "다정고", "학원가"];
  var state = { mode: "academy", destination: "d4" };

  /* ---------------------------------------------------------- tabs */
  var tabs = $$(".tab");
  var panels = { shuttle: $("#panel-shuttle"), guardian: $("#panel-guardian"), signal: $("#panel-signal") };

  function selectTab(name) {
    tabs.forEach(function (tab) {
      var active = tab.dataset.tab === name;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", active ? "true" : "false");
    });
    Object.keys(panels).forEach(function (key) {
      var panel = panels[key];
      if (!panel) return;
      panel.classList.toggle("is-active", key === name);
    });
    var content = $(".content");
    if (content) content.scrollTop = 0;
    if (name === "signal") startSignalLoop(true);
  }

  tabs.forEach(function (tab) {
    tab.addEventListener("click", function () { selectTab(tab.dataset.tab); });
  });

  document.addEventListener("click", function (event) {
    var jump = event.target.closest ? event.target.closest("[data-jump]") : null;
    if (jump) selectTab(jump.getAttribute("data-jump"));
  });

  /* ---------------------------------------------------------- map */
  var STOPS = [
    { label: "새롬1", t: 0.045, side: -1 },
    { label: "새롬중", t: 0.17, side: 1, hub: true },
    { label: "새롬5", t: 0.31, side: -1 },
    { label: "BRT", t: 0.45, side: 1 },
    { label: "다정2", t: 0.6, side: -1 },
    { label: "다정고", t: 0.73, side: 1, hub: true },
    { label: "학원가", t: 0.87, side: -1, hub: true },
    { label: "호수공원", t: 0.97, side: 1 }
  ];
  var SVG_NS = "http://www.w3.org/2000/svg";
  var roadPath = $("#roadLine");
  var stopLayer = $("#stopLayer");
  var shuttleLayer = $("#shuttleLayer");
  var pathLength = 0;
  var shuttles = [];
  var mapReady = false;

  function pointAt(t) {
    if (!pathLength) return { x: 0, y: 0, angle: 0 };
    var clamped = Math.max(0, Math.min(0.999, t));
    var p = roadPath.getPointAtLength(clamped * pathLength);
    var ahead = roadPath.getPointAtLength(Math.min(pathLength, (clamped + 0.008) * pathLength));
    var angle = Math.atan2(ahead.y - p.y, ahead.x - p.x) * 180 / Math.PI;
    return { x: p.x, y: p.y, angle: angle };
  }

  function buildMap() {
    if (!roadPath || !stopLayer || !shuttleLayer) return;
    pathLength = roadPath.getTotalLength();
    if (!pathLength) return;

    STOPS.forEach(function (stop) {
      var pos = pointAt(stop.t);
      var dot = document.createElementNS(SVG_NS, "circle");
      dot.setAttribute("cx", pos.x.toFixed(1));
      dot.setAttribute("cy", pos.y.toFixed(1));
      dot.setAttribute("r", stop.hub ? "4.2" : "3.2");
      dot.setAttribute("class", "stop-dot" + (stop.hub ? " is-hub" : ""));
      stopLayer.appendChild(dot);

      var label = document.createElementNS(SVG_NS, "text");
      label.setAttribute("x", pos.x.toFixed(1));
      label.setAttribute("y", (pos.y + (stop.side > 0 ? 13 : -8)).toFixed(1));
      label.setAttribute("text-anchor", "middle");
      label.setAttribute("class", "stop-label" + (stop.hub ? " is-hub" : ""));
      label.textContent = stop.label;
      stopLayer.appendChild(label);
    });

    [
      { t: 0.36, speed: 0.0085 },
      { t: 0.78, speed: 0.0065 }
    ].forEach(function (config) {
      var group = document.createElementNS(SVG_NS, "g");
      group.setAttribute("class", "shuttle");
      group.setAttribute("transform", "translate(0 0)");

      var halo = document.createElementNS(SVG_NS, "circle");
      halo.setAttribute("r", "14");
      halo.setAttribute("fill", "url(#haloGrad)");
      halo.setAttribute("class", "shuttle-halo");
      group.appendChild(halo);

      var body = document.createElementNS(SVG_NS, "rect");
      body.setAttribute("x", "-13");
      body.setAttribute("y", "-7");
      body.setAttribute("width", "26");
      body.setAttribute("height", "14");
      body.setAttribute("rx", "4.5");
      body.setAttribute("fill", "url(#shuttleGrad)");
      body.setAttribute("class", "shuttle-body");
      group.appendChild(body);

      var windowA = document.createElementNS(SVG_NS, "rect");
      windowA.setAttribute("x", "-8");
      windowA.setAttribute("y", "-3.6");
      windowA.setAttribute("width", "7");
      windowA.setAttribute("height", "7.2");
      windowA.setAttribute("rx", "1.6");
      windowA.setAttribute("fill", "#072A2A");
      windowA.setAttribute("opacity", "0.5");
      group.appendChild(windowA);

      var windowB = document.createElementNS(SVG_NS, "rect");
      windowB.setAttribute("x", "1");
      windowB.setAttribute("y", "-3.6");
      windowB.setAttribute("width", "7");
      windowB.setAttribute("height", "7.2");
      windowB.setAttribute("rx", "1.6");
      windowB.setAttribute("fill", "#072A2A");
      windowB.setAttribute("opacity", "0.5");
      group.appendChild(windowB);

      shuttleLayer.appendChild(group);
      shuttles.push({ el: group, t: config.t, speed: config.speed });
    });

    mapReady = true;
    placeShuttles(0);
    requestAnimationFrame(tickMap);
  }

  function placeShuttles() {
    shuttles.forEach(function (shuttle) {
      var pos = pointAt(shuttle.t);
      shuttle.el.setAttribute("transform", "translate(" + pos.x.toFixed(1) + " " + pos.y.toFixed(1) + ") rotate(" + pos.angle.toFixed(1) + ")");
    });
  }

  var lastFrame = 0;
  function tickMap(now) {
    if (!mapReady) return;
    if (!lastFrame) lastFrame = now;
    var delta = Math.min(120, now - lastFrame);
    lastFrame = now;

    if (!document.hidden) {
      shuttles.forEach(function (shuttle) {
        shuttle.t += shuttle.speed * (delta / 1000);
        if (shuttle.t >= 0.995) shuttle.t -= 0.99;
      });
      placeShuttles();
    }
    requestAnimationFrame(tickMap);
  }

  /* ---------------------------------------------------------- chart */
  var chartEl = $("#chart");

  function renderChart(mode) {
    if (!chartEl) return;
    var demand = mode.demand;
    var peak = Math.max.apply(null, demand);
    chartEl.innerHTML = "";
    demand.forEach(function (value, index) {
      var col = document.createElement("div");
      col.className = "bar-col";

      var valueEl = document.createElement("span");
      valueEl.className = "bar-value";
      valueEl.textContent = value;
      valueEl.style.animationDelay = (0.18 + index * 0.04) + "s";

      var bar = document.createElement("div");
      bar.className = "bar" + (value === peak ? " is-peak" : "");
      bar.style.height = "0px";

      var label = document.createElement("span");
      label.className = "bar-label";
      label.textContent = BAR_STOPS[index];

      col.appendChild(valueEl);
      col.appendChild(bar);
      col.appendChild(label);
      chartEl.appendChild(col);

      var target = Math.round((value / 100) * 96);
      requestAnimationFrame(function () {
        requestAnimationFrame(function () { bar.style.height = target + "px"; });
      });
    });
  }

  function renderChips(mode) {
    var chipsEl = $("#signalChips");
    if (!chipsEl) return;
    chipsEl.innerHTML = "";
    mode.chips.forEach(function (chip) {
      var el = document.createElement("span");
      el.className = "chip" + (chip.accent ? " is-accent" : "");
      var dot = document.createElement("i");
      el.appendChild(dot);
      el.appendChild(document.createTextNode(chip.text));
      chipsEl.appendChild(el);
    });
  }

  /* ---------------------------------------------------------- destination */
  var DESTS = [
    { id: "s1", name: "새롬동 1단지", meta: "약 5분 · 2개 정류장" },
    { id: "s5", name: "새롬동 5단지", meta: "약 7분 · 3개 정류장" },
    { id: "d2", name: "다정동 2단지", meta: "약 9분 · 4개 정류장" },
    { id: "d4", name: "다정동 4단지", meta: "약 10분 · 4개 정류장" }
  ];
  var destGrid = $("#destGrid");

  function renderDests() {
    if (!destGrid) return;
    destGrid.innerHTML = "";
    DESTS.forEach(function (dest) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "dest-btn" + (state.destination === dest.id ? " is-selected" : "");
      btn.setAttribute("data-dest", dest.id);

      var wrap = document.createElement("span");
      wrap.appendChild(document.createTextNode(dest.name));
      var small = document.createElement("small");
      small.textContent = dest.meta;
      wrap.appendChild(small);
      btn.appendChild(wrap);

      btn.addEventListener("click", function () {
        state.destination = dest.id;
        $$(".dest-btn", destGrid).forEach(function (other) {
          other.classList.toggle("is-selected", other === btn);
        });
        toast(dest.name + "으로 호출합니다");
      });
      destGrid.appendChild(btn);
    });
  }

  /* ---------------------------------------------------------- call flow */
  var callBtn = $("#callBtn");
  var callResult = $("#callResult");
  var ctaHint = $("#ctaHint");
  var CALL_TOTAL = 252;
  var call = { status: "idle", left: CALL_TOTAL, timer: null };

  function formatTime(seconds) {
    var m = Math.floor(seconds / 60);
    var s = seconds % 60;
    return m + ":" + (s < 10 ? "0" : "") + s;
  }

  function ringMarkup() {
    var radius = 30;
    var circumference = 2 * Math.PI * radius;
    return (
      '<div class="ring">' +
        '<svg width="68" height="68" viewBox="0 0 68 68">' +
          '<circle class="ring-track" cx="34" cy="34" r="' + radius + '" fill="none" stroke-width="5" />' +
          '<circle class="ring-bar" cx="34" cy="34" r="' + radius + '" fill="none" stroke-width="5" ' +
            'stroke-dasharray="' + circumference.toFixed(1) + '" stroke-dashoffset="0" />' +
        "</svg>" +
        '<div class="ring-text"><strong>' + formatTime(call.left) + "</strong><small>도착까지</small></div>" +
      "</div>"
    );
  }

  function updateRing() {
    var bar = $(".ring-bar", callResult);
    var text = $(".ring-text strong", callResult);
    if (!bar || !text) return;
    var radius = 30;
    var circumference = 2 * Math.PI * radius;
    var progress = Math.max(0, Math.min(1, call.left / CALL_TOTAL));
    bar.setAttribute("stroke-dashoffset", (circumference * (1 - progress)).toFixed(1));
    text.textContent = formatTime(Math.max(0, call.left));
  }

  function renderMatch() {
    var dest = DESTS.filter(function (d) { return d.id === state.destination; })[0] || DESTS[3];
    callResult.hidden = false;
    callResult.innerHTML =
      '<div class="match-head">' +
        "<div>" +
          '<div class="match-title">같은 방향 4명 매칭 완료</div>' +
          '<div class="match-sub">' + dest.name + " · 탑승 5분 이내 출발</div>" +
        "</div>" +
        '<div class="avatars" aria-label="함께 탑승하는 학생 4명"><span>1</span><span>2</span><span>3</span><span>4</span></div>' +
      "</div>" +
      '<div class="eta-row">' +
        ringMarkup() +
        '<div class="eta-copy">' +
          "<strong>미리온 07호가 오고 있어요</strong>" +
          "<p>12인승 전기 셔틀 · 안전요원 동승<br />정류장까지 실시간 위치가 공유됩니다.</p>" +
        "</div>" +
      "</div>" +
      '<ul class="ride-rows">' +
        "<li>탑승 인원 <b>4명</b> · 같은 학교·같은 방향</li>" +
        "<li>예상 이동 <b>10분</b> · 우선신호 연동 구간 2곳</li>" +
        "<li>하차 지점 <b>" + dest.name + "</b> · 보호자 알림 자동 전송</li>" +
      "</ul>" +
      '<p class="match-note">수요예측으로 미리 대기 중인 셔틀이라 호출 후 평균 5분 안에 탑승합니다.</p>' +
      '<button type="button" class="jump-btn" data-jump="guardian">보호자 알림 화면 보기 →</button>';

    var badge = $(".match-title", callResult);
    if (badge) badge.textContent = "같은 방향 4명 매칭 완료";
  }

  function renderBoarding() {
    callResult.innerHTML =
      '<div class="match-head">' +
        "<div>" +
          '<div class="match-title">탑승이 확인되었습니다</div>' +
          '<div class="match-sub">보호자 2명에게 탑승 알림을 보냈습니다</div>' +
        "</div>" +
        '<span class="badge badge-mint"><i class="badge-dot"></i>탑승</span>' +
      "</div>" +
      '<ul class="ride-rows">' +
        "<li>차량 <b>미리온 07호</b> · 21:04 탑승</li>" +
        "<li>다정동 4단지 방면 · 남은 정류장 1개</li>" +
        "<li>집 앞 30m 안심 하차 적용</li>" +
      "</ul>" +
      '<button type="button" class="jump-btn" data-jump="guardian">보호자 알림 화면 보기 →</button>' +
      '<button type="button" class="ghost-btn wide" id="callReset">다시 시연하기</button>';
  }

  function startCall() {
    if (call.status === "matching" || call.status === "riding") return;
    if (!state.destination) {
      callBtn.classList.add("is-shake");
      setTimeout(function () { callBtn.classList.remove("is-shake"); }, 420);
      toast("목적지 단지를 먼저 선택해 주세요.");
      return;
    }

    call.status = "matching";
    call.left = CALL_TOTAL;
    callResult.hidden = true;
    callBtn.classList.add("is-busy");
    callBtn.textContent = "같은 방향 학생을 찾는 중…";
    ctaHint.textContent = "수요예측 결과와 가까운 셔틀을 대조하고 있습니다.";

    setTimeout(function () {
      call.status = "riding";
      callBtn.classList.remove("is-busy");
      callBtn.textContent = "안심 셔틀 호출";
      ctaHint.textContent = "도착까지 남은 시간이 줄어드는 동안 보호자 알림도 함께 전송됩니다.";
      renderMatch();
      updateRing();
      call.timer = setInterval(function () {
        call.left -= 1;
        if (call.left <= 0) {
          clearInterval(call.timer);
          call.timer = null;
          call.status = "boarded";
          renderBoarding();
          onBoarded();
          return;
        }
        updateRing();
      }, 1000);
    }, 1500);
  }

  function onBoarded() {
    var boarded = $("#childBoarded");
    if (boarded) boarded.textContent = "21:04";
    var badge = $("#childBadge");
    if (badge) badge.innerHTML = '<i class="badge-dot"></i>탑승 완료';
    var caption = $("#trackCaption");
    if (caption) caption.textContent = "탑승이 확인되어 보호자 알림을 전송했습니다.";
    var fill = $("#trackFill");
    var bus = $("#trackBus");
    if (fill) fill.style.width = "18%";
    if (bus) bus.style.left = "18%";
    var items = $$("#timeline li");
    items.forEach(function (item, index) {
      if (index < 2) item.classList.add("is-done");
      item.classList.toggle("is-current", index === 2);
    });
    toast("탑승 알림이 보호자에게 전송되었습니다.");
  }

  if (callBtn) callBtn.addEventListener("click", startCall);

  document.addEventListener("click", function (event) {
    if (event.target && event.target.id === "callReset") {
      if (call.timer) { clearInterval(call.timer); call.timer = null; }
      call.status = "idle";
      call.left = CALL_TOTAL;
      callResult.hidden = true;
      callResult.innerHTML = "";
      ctaHint.textContent = "같은 방향 학생을 묶어 5분 안에 출발합니다.";
      toast("시연을 처음 상태로 되돌렸습니다.");
    }
  });

  /* ---------------------------------------------------------- guardian */
  $$(".switch").forEach(function (toggle) {
    toggle.addEventListener("click", function () {
      var on = !toggle.classList.contains("is-on");
      toggle.classList.toggle("is-on", on);
      toggle.setAttribute("aria-checked", on ? "true" : "false");
      var label = toggle.getAttribute("aria-label") || "설정";
      toast(label + (on ? " 켜짐" : " 꺼짐"));
    });
  });

  var alertCard = $("#alertCard");
  var alertTimers = [];

  function clearAlertTimers() {
    alertTimers.forEach(function (timer) { clearTimeout(timer); });
    alertTimers = [];
  }

  function runAlert(type) {
    if (!alertCard) return;
    clearAlertTimers();
    alertCard.hidden = false;

    var title = $("#alertTitle");
    var desc = $("#alertDesc");
    var steps = $$("#alertSteps li");

    if (type === "deviation") {
      title.textContent = "경로 이탈 감지";
      desc.textContent = "노선에서 380m 벗어났습니다 · 관제센터 확인 중";
    } else {
      title.textContent = "미탑승 의심";
      desc.textContent = "정류장 도착 후 3분이 지났습니다 · 관제센터 확인 중";
    }

    steps.forEach(function (step) { step.classList.remove("is-done"); });

    alertTimers.push(setTimeout(function () {
      if (steps[0]) steps[0].classList.add("is-done");
    }, 350));
    alertTimers.push(setTimeout(function () {
      if (steps[1]) steps[1].classList.add("is-done");
    }, 1700));
    alertTimers.push(setTimeout(function () {
      if (steps[2]) steps[2].classList.add("is-done");
      desc.textContent = "관제센터 확인 완료 · 기사 연결 · 보호자 통화 연결";
    }, 3200));

    var item = document.createElement("li");
    item.className = "is-alert";
    var time = document.createElement("span");
    time.className = "tl-time";
    time.textContent = "21:05";
    var body = document.createElement("div");
    body.className = "tl-body";
    var strong = document.createElement("strong");
    strong.textContent = type === "deviation" ? "경로 이탈 알림" : "미탑승 알림";
    var p = document.createElement("p");
    p.textContent = "관제센터 · 보호자 2명에게 동시 발송";
    body.appendChild(strong);
    body.appendChild(p);
    item.appendChild(time);
    item.appendChild(body);

    var timeline = $("#timeline");
    if (timeline) {
      var existing = timeline.querySelector(".is-alert");
      if (existing) existing.remove();
      timeline.insertBefore(item, timeline.firstChild);
    }

    toast(type === "deviation" ? "경로 이탈 알림을 발송했습니다." : "미탑승 알림을 발송했습니다.");
  }

  var testNoBoard = $("#testNoBoard");
  var testDeviation = $("#testDeviation");
  var alertClose = $("#alertClose");
  if (testNoBoard) testNoBoard.addEventListener("click", function () { runAlert("noboard"); });
  if (testDeviation) testDeviation.addEventListener("click", function () { runAlert("deviation"); });
  if (alertClose) alertClose.addEventListener("click", function () {
    clearAlertTimers();
    alertCard.hidden = true;
    toast("상황을 종료했습니다.");
  });

  /* ---------------------------------------------------------- signal */
  var priorityBadge = $("#priorityBadge");
  var signalStatus = $("#signalStatus");
  var signalCount = $("#signalCount");
  var junctionShuttle = $("#junctionShuttle");
  var lamps = { red: $(".lamp-red"), amber: $(".lamp-amber"), green: $(".lamp-green") };
  var signalTimers = [];
  var signalCountTimer = null;
  var signalRunning = false;

  function setLamp(color) {
    Object.keys(lamps).forEach(function (key) {
      if (!lamps[key]) return;
      lamps[key].classList.toggle("is-on", key === color);
    });
  }

  function setShuttleX(x, animate) {
    if (!junctionShuttle) return;
    if (animate === false) {
      junctionShuttle.style.transition = "none";
      junctionShuttle.setAttribute("transform", "translate(" + x + " 100)");
      void junctionShuttle.getBoundingClientRect();
      junctionShuttle.style.transition = "";
    } else {
      junctionShuttle.setAttribute("transform", "translate(" + x + " 100)");
    }
  }

  function clearSignalTimers() {
    signalTimers.forEach(function (timer) { clearTimeout(timer); });
    signalTimers = [];
    if (signalCountTimer) { clearInterval(signalCountTimer); signalCountTimer = null; }
  }

  function startSignalLoop(restart) {
    if (signalRunning && !restart) return;
    clearSignalTimers();
    signalRunning = true;

    function approach() {
      setShuttleX(26, false);
      setLamp("red");
      if (priorityBadge) priorityBadge.textContent = "접근 감지";
      if (priorityBadge) priorityBadge.className = "badge badge-amber";
      if (signalStatus) signalStatus.classList.remove("is-green");
      var text = $(".ss-text", signalStatus);
      if (text) text.textContent = "셔틀이 교차로 120m 앞에서 접근 중입니다.";
      if (signalCount) signalCount.textContent = "120m";

      signalTimers.push(setTimeout(function () {
        setShuttleX(118, true);
        setLamp("amber");
        if (priorityBadge) priorityBadge.textContent = "우선신호 요청";
        if (text) text.textContent = "신호제어기에 우선신호를 요청했습니다.";
        if (signalCount) signalCount.textContent = "요청";

        signalTimers.push(setTimeout(granted, 1800));
      }, 1600));
    }

    function granted() {
      setLamp("green");
      if (priorityBadge) { priorityBadge.textContent = "우선신호 작동"; priorityBadge.className = "badge badge-mint"; }
      if (signalStatus) signalStatus.classList.add("is-green");
      var text = $(".ss-text", signalStatus);
      if (text) text.textContent = "셔틀 통과를 위해 녹색 신호를 유지합니다.";
      setShuttleX(196, true);

      var left = 8;
      if (signalCount) signalCount.textContent = left + "초";
      if (signalCountTimer) clearInterval(signalCountTimer);
      signalCountTimer = setInterval(function () {
        left -= 1;
        if (signalCount) signalCount.textContent = Math.max(0, left) + "초";
        if (left <= 0) {
          clearInterval(signalCountTimer);
          signalCountTimer = null;
        }
      }, 1000);

      signalTimers.push(setTimeout(function () {
        setShuttleX(320, true);
        signalTimers.push(setTimeout(approach, 1200));
      }, 4200));
    }

    approach();
  }

  var priorityBtn = $("#priorityBtn");
  if (priorityBtn) priorityBtn.addEventListener("click", function () {
    startSignalLoop(true);
    toast("우선신호 시연을 다시 시작합니다.");
  });

  var crossing = $("#crossing");
  if (crossing) {
    for (var i = 0; i < 18; i += 1) {
      var person = document.createElement("span");
      person.className = "person";
      crossing.appendChild(person);
    }
  }

  var extendBtn = $("#extendBtn");
  var extendStatus = $("#extendStatus");
  var extendCount = $("#extendCount");
  var extendTimer = null;

  if (extendBtn) extendBtn.addEventListener("click", function () {
    if (!extendStatus || !extendCount) return;
    extendStatus.hidden = false;
    extendBtn.disabled = true;
    extendBtn.textContent = "보행신호 연장 중…";

    var persons = $$(".person", crossing);
    persons.forEach(function (person, index) {
      setTimeout(function () { person.classList.add("is-go"); }, index * 45);
    });

    var left = 10;
    extendCount.textContent = left;
    if (extendTimer) clearInterval(extendTimer);
    extendTimer = setInterval(function () {
      left -= 1;
      extendCount.textContent = Math.max(0, left);
      if (left <= 0) {
        clearInterval(extendTimer);
        extendTimer = null;
        setTimeout(function () {
          extendStatus.hidden = true;
          extendBtn.disabled = false;
          extendBtn.textContent = "보행신호 연장 시뮬레이션";
          persons.forEach(function (person) { setTimeout(function () { person.classList.remove("is-go"); }, 600); });
        }, 900);
      }
    }, 1000);

    toast("대기 18명 감지 · 보행신호를 10초 연장했습니다.");
  });

  /* ---------------------------------------------------------- init */
  function applyMode(key) {
    var mode = MODES[key];
    if (!mode) return;
    state.mode = key;

    $$(".mode-btn").forEach(function (btn) {
      var active = btn.dataset.mode === key;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });

    var title = $("#forecastTitle");
    if (title) title.textContent = mode.headline;
    var delta = $("#forecastDelta");
    if (delta) delta.textContent = mode.delta;
    var note = $("#mapNote");
    if (note) note.innerHTML = mode.note;

    renderChart(mode);
    renderChips(mode);
  }

  $$(".mode-btn").forEach(function (btn) {
    btn.addEventListener("click", function () {
      applyMode(btn.dataset.mode);
      toast(MODES[btn.dataset.mode].label + " 시간대 예측으로 전환했습니다.");
    });
  });

  renderDests();
  applyMode(state.mode);
  buildMap();
  setLamp("red");
})();
