// UK speeding fine calculator. Pure functions first (no document access), then the page wiring.
// Sources: NPCC Guidance on the Enforcement and Disposal of Speeding Offences (2025), version 2.0
// (guidance for police, mph); Sentencing Council speeding guideline and fine bands (England and Wales).

// Per posted limit: [course from, course to, fixed penalty from, court summons from, band B from, band C from].
var UK_NPCC = {
  20: [24, 31, 24, 35, 31, 41],
  30: [35, 42, 35, 50, 41, 51],
  40: [46, 53, 46, 66, 56, 66],
  50: [57, 64, 57, 76, 66, 76],
  60: [68, 75, 68, 86, 81, 91],
  70: [79, 86, 79, 96, 91, 101],
};

// Court bands: points or ban, and fine as a percentage of relevant weekly income [start, low, high].
var UK_BANDS = {
  A: { points: "3 points", pct: [50, 25, 75] },
  B: { points: "4 to 6 points, or a ban of 7 to 28 days", pct: [100, 75, 125] },
  C: { points: "6 points, or a ban of 7 to 56 days", pct: [150, 125, 175] },
};

var UK_MIN_INCOME = 120;
var UK_FIXED_PENALTY = 100;

function ukBand(limit, speed) {
  var row = UK_NPCC[limit];
  if (speed >= row[5]) return "C";
  if (speed >= row[4]) return "B";
  return "A";
}

// Fine for a court band from weekly income after tax and National Insurance.
// Returns null when no income was given.
function ukCourtFine(band, income, motorway) {
  if (income === null || income === undefined || isNaN(income) || income < 0) return null;
  var weekly = Math.max(income, UK_MIN_INCOME);
  var cap = motorway ? 2500 : 1000;
  var p = UK_BANDS[band].pct;
  var amount = function (pc) { return Math.round(weekly * pc / 100); };
  var raw = [amount(p[0]), amount(p[1]), amount(p[2])];
  return {
    weekly: weekly,
    cap: cap,
    start: Math.min(raw[0], cap),
    low: Math.min(raw[1], cap),
    high: Math.min(raw[2], cap),
    capped: raw[2] > cap || raw[0] > cap,
  };
}

// kind: "none" | "below" | "course" | "fixed" | "court"
function ukModel(limit, speed, opts) {
  var row = UK_NPCC[limit];
  var over = speed - limit;
  var model = { limit: limit, speed: speed, over: over, row: row };
  if (over <= 0) {
    model.kind = "none";
    return model;
  }
  model.band = ukBand(limit, speed);
  model.court = ukCourtFine(model.band, opts.income, opts.motorway);
  if (speed < row[0]) {
    model.kind = "below";
  } else if (speed >= row[3]) {
    model.kind = "court";
  } else if (speed <= row[1]) {
    model.kind = "course";
    model.eligible = !opts.course;
  } else {
    model.kind = "fixed";
  }
  return model;
}

function ukMoney(amount) {
  return "£" + amount.toLocaleString("en-GB");
}

function ukNote(text, tone) {
  return '<li class="calc-note' + (tone ? " is-" + tone : "") + '">' + text + "</li>";
}

function ukRender(model, opts) {
  var limit = model.limit, speed = model.speed, row = model.row;
  var label = speed + " mph in a " + limit + " mph limit";

  if (model.kind === "none") {
    return '<span class="calc-kicker">No speeding offence</span>' +
      '<span class="calc-total">£0</span>' +
      '<span class="calc-summary">' + speed + " mph is at or below the posted " + limit + " mph limit. Check the sign: limits change and the sign always wins.</span>";
  }

  var kicker, total, summary, outcome, totalClass = "";
  if (model.kind === "below") {
    kicker = "Over the limit, below the speed where police guidance starts";
    total = "Still an offence";
    summary = label + " · " + model.over + " mph over · police guidance starts at " + row[0] + " mph";
    outcome = "Below the guidance speeds. Police can still act.";
  } else if (model.kind === "course") {
    if (model.eligible) {
      kicker = "Police guidance range: speed awareness course, if offered";
      total = "Course or " + ukMoney(UK_FIXED_PENALTY);
      summary = label + " · course if you are eligible, otherwise a " + ukMoney(UK_FIXED_PENALTY) + " fixed penalty and 3 points";
      outcome = "Speed awareness course if offered, otherwise " + ukMoney(UK_FIXED_PENALTY) + " and 3 points";
    } else {
      kicker = "Police guidance range: fixed penalty (no course after one in 3 years)";
      total = ukMoney(UK_FIXED_PENALTY);
      summary = label + " · fixed penalty and 3 points. A course is not offered if you did one in the past 3 years.";
      outcome = "Fixed penalty " + ukMoney(UK_FIXED_PENALTY) + " and 3 points";
    }
  } else if (model.kind === "fixed") {
    kicker = "Police guidance range: fixed penalty";
    total = ukMoney(UK_FIXED_PENALTY);
    summary = label + " · fixed penalty and 3 points. This is above the speed where a course is offered (" + row[1] + " mph).";
    outcome = "Fixed penalty " + ukMoney(UK_FIXED_PENALTY) + " and 3 points";
  } else {
    kicker = "Police guidance range: court summons";
    total = "Court";
    totalClass = " is-alert";
    summary = label + " · " + model.over + " mph over · guidance points to a court summons from " + row[3] + " mph";
    outcome = "Court summons";
  }

  var band = model.band, b = UK_BANDS[band], c = model.court;
  var rows = "<div><dt>Police guidance outcome</dt><dd>" + outcome + "</dd></div>" +
    "<div><dt>Court guideline band if it went to court</dt><dd>Band " + band + "</dd></div>" +
    "<div><dt>Court points or ban</dt><dd>" + b.points + "</dd></div>";
  if (c) {
    rows += "<div><dt>Court fine, starting point (" + b.pct[0] + "% of " + ukMoney(c.weekly) + " a week)</dt><dd>" + ukMoney(c.start) + "</dd></div>" +
      "<div><dt>Court fine, range (" + b.pct[1] + "% to " + b.pct[2] + "%)</dt><dd>" + ukMoney(c.low) + " to " + ukMoney(c.high) + "</dd></div>";
  } else {
    rows += "<div><dt>Court fine</dt><dd>" + b.pct[0] + "% of weekly income (" + b.pct[1] + "% to " + b.pct[2] + "%)</dd></div>";
  }

  var notes = "";
  if (model.kind === "below") {
    notes += ukNote("<strong>Guidance, not an allowance:</strong> any speed over the limit is an offence. The speeds in the police guidance are not a safe margin, and forces can still act below them.", "caution");
  } else if (model.kind === "course") {
    notes += ukNote("<strong>The police decide:</strong> there is no automatic right to a course, however low the speed. A course is not offered if you did one in the past 3 years. Without one, the fixed penalty is " + ukMoney(UK_FIXED_PENALTY) + " and 3 points.", "caution");
  } else if (model.kind === "fixed") {
    notes += ukNote("<strong>Fixed penalty:</strong> " + ukMoney(UK_FIXED_PENALTY) + " and 3 points, which stay on your licence for 4 years. Above " + row[1] + " mph in a " + limit + " the guidance has no course.", "caution");
  } else {
    notes += ukNote("<strong>Court:</strong> from " + row[3] + " mph in a " + limit + " the police guidance points to a summons instead of a fixed penalty.", "alert");
  }
  if (model.kind === "course" || model.kind === "fixed") {
    notes += ukNote("<strong>Northern Ireland:</strong> nidirect gives the fixed penalty as £60 (plus a £5 levy if you are 18 or over) and 3 points.");
  }
  if (model.kind === "course" && model.eligible) {
    notes += ukNote("<strong>Scotland:</strong> nidirect says courses can be booked throughout the UK, excluding Scotland.");
  }
  if (model.kind !== "below") {
    notes += ukNote("<strong>Points:</strong> 12 or more points within 3 years can mean disqualification. New drivers (within 2 years of passing) lose their licence at 6 or more points.");
  }
  if (band === "C") {
    notes += ukNote("<strong>Far over the limit:</strong> if a speed is grossly in excess of the limit, the court should consider a ban of more than 56 days.", "alert");
  }
  notes += ukNote("<strong>Court lines:</strong> the bands and percentages apply to England and Wales. A guilty plea reduces the fine, and other court charges can be added.");
  if (c) {
    notes += ukNote("<strong>Fine maths:</strong> relevant weekly income is your income after tax and National Insurance, or £" + UK_MIN_INCOME + " if it is £" + UK_MIN_INCOME + " or less. The court maximum is " + ukMoney(c.cap) + (opts.motorway ? " on a motorway" : "") + "." + (c.capped ? " The figures above are capped at that maximum." : ""));
  } else {
    notes += ukNote("<strong>Add your income</strong> to see the court fine in pounds. The court maximum is " + (opts.motorway ? "£2,500 on a motorway" : "£1,000 (£2,500 on a motorway)") + ".");
  }

  return '<span class="calc-kicker">' + kicker + "</span>" +
    '<span class="calc-total' + totalClass + '">' + total + "</span>" +
    '<span class="calc-summary">' + summary + "</span>" +
    '<dl class="calc-breakdown">' + rows + "</dl>" +
    '<ul class="calc-notes">' + notes + "</ul>";
}

(function () {
  var form = document.querySelector("[data-fine-calc]");
  var result = document.querySelector("[data-calc-result]");

  if (!form || !result) {
    return;
  }

  function render() {
    var limit = Number(form.elements.limit.value);
    var speed = Math.round(Number(form.elements.speed.value));
    var raw = form.elements.income.value;
    var opts = {
      motorway: form.elements.motorway.checked,
      course: form.elements.course.checked,
      income: raw === "" ? null : Number(raw),
    };

    if (!speed || speed < 1 || speed > 200) {
      result.innerHTML =
        '<span class="calc-kicker">Waiting for a speed</span>' +
        '<span class="calc-summary">Enter your recorded speed in mph to see what the guidance says.</span>';
      return;
    }

    result.innerHTML = ukRender(ukModel(limit, speed, opts), opts);
  }

  form.addEventListener("input", render);
  form.addEventListener("change", render);
  form.addEventListener("submit", function (event) {
    event.preventDefault();
    render();
  });

  render();
})();
