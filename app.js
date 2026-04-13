const defaults = {
  scenarioName: "SATCOM Demonstrator",
  linkDirection: "full",
  uplinkFrequencyGHz: 14,
  downlinkFrequencyGHz: 12,
  dataRateMbps: 25,
  txPowerDbw: 8,
  txAntennaGainDbi: 44,
  txLossesDb: 1.5,
  rxAntennaGainDbi: 39,
  systemNoiseTempK: 180,
  implementationLossDb: 1.2,
  rangeKm: 38000,
  atmosphericLossDb: 1.1,
  pointingLossDb: 0.6,
  polarizationLossDb: 0.3,
  rainFadeDb: 2.5,
  requiredEbNoDb: 8.5,
};

const formatters = {
  db: (value) => `${value.toFixed(2)} dB`,
  dbw: (value) => `${value.toFixed(2)} dBW`,
  dbk: (value) => `${value.toFixed(2)} dB/K`,
  dbhz: (value) => `${value.toFixed(2)} dB-Hz`,
  dbwhz: (value) => `${value.toFixed(2)} dBW/Hz`,
};

const dom = {
  resetButton: document.getElementById("reset-button"),
  heroCn0: document.getElementById("hero-cn0"),
  heroMargin: document.getElementById("hero-margin"),
  txEirp: document.getElementById("txEirp"),
  uplinkLoss: document.getElementById("uplinkLoss"),
  downlinkLoss: document.getElementById("downlinkLoss"),
  gtValue: document.getElementById("gtValue"),
  cn0Value: document.getElementById("cn0Value"),
  linkMargin: document.getElementById("linkMargin"),
  uplinkFspl: document.getElementById("uplinkFspl"),
  downlinkFspl: document.getElementById("downlinkFspl"),
  otherLosses: document.getElementById("otherLosses"),
  noiseDensity: document.getElementById("noiseDensity"),
  ebNoValue: document.getElementById("ebNoValue"),
  requiredEbNoValue: document.getElementById("requiredEbNoValue"),
  bitrateTerm: document.getElementById("bitrateTerm"),
  statusValue: document.getElementById("statusValue"),
};

const fields = Object.keys(defaults).reduce((accumulator, key) => {
  accumulator[key] = document.getElementById(key);
  return accumulator;
}, {});

function getValues() {
  return Object.fromEntries(
    Object.entries(fields).map(([key, element]) => {
      if (!element) {
        return [key, defaults[key]];
      }

      if (element.type === "number") {
        const parsed = Number.parseFloat(element.value);
        return [key, Number.isFinite(parsed) ? parsed : 0];
      }

      return [key, element.value];
    })
  );
}

function freeSpacePathLoss(frequencyGHz, rangeKm) {
  return 92.45 + 20 * Math.log10(frequencyGHz) + 20 * Math.log10(rangeKm);
}

function noiseTemperatureToDb(systemNoiseTempK) {
  return 10 * Math.log10(systemNoiseTempK);
}

function bitrateToDbHz(dataRateMbps) {
  return 10 * Math.log10(dataRateMbps * 1_000_000);
}

function computeLinkBudget(values) {
  const txEirpDbw = values.txPowerDbw + values.txAntennaGainDbi - values.txLossesDb;
  const uplinkFsplDb = freeSpacePathLoss(values.uplinkFrequencyGHz, values.rangeKm);
  const downlinkFsplDb = freeSpacePathLoss(values.downlinkFrequencyGHz, values.rangeKm);
  const otherLossesDb =
    values.atmosphericLossDb +
    values.pointingLossDb +
    values.polarizationLossDb +
    values.rainFadeDb +
    values.implementationLossDb;

  const uplinkPathLossDb = uplinkFsplDb + otherLossesDb;
  const downlinkPathLossDb = downlinkFsplDb + otherLossesDb;

  // G/T approximation for the receive system; this is intentionally isolated for later refinement.
  const gtDbPerK = values.rxAntennaGainDbi - noiseTemperatureToDb(values.systemNoiseTempK);
  const noiseDensityDbwPerHz = -228.6 + noiseTemperatureToDb(values.systemNoiseTempK);

  const directionalCn0 = {
    uplink: txEirpDbw - uplinkPathLossDb + gtDbPerK + 228.6,
    downlink: txEirpDbw - downlinkPathLossDb + gtDbPerK + 228.6,
  };

  let compositeCn0DbHz = directionalCn0.downlink;
  if (values.linkDirection === "uplink") {
    compositeCn0DbHz = directionalCn0.uplink;
  } else if (values.linkDirection === "full") {
    compositeCn0DbHz = 10 * Math.log10(
      1 /
        (10 ** (-directionalCn0.uplink / 10) +
          10 ** (-directionalCn0.downlink / 10))
    );
  }

  const bitrateTermDb = bitrateToDbHz(values.dataRateMbps);
  const ebNoDb = compositeCn0DbHz - bitrateTermDb;
  const linkMarginDb = ebNoDb - values.requiredEbNoDb;

  return {
    txEirpDbw,
    uplinkFsplDb,
    downlinkFsplDb,
    otherLossesDb,
    uplinkPathLossDb,
    downlinkPathLossDb,
    gtDbPerK,
    noiseDensityDbwPerHz,
    compositeCn0DbHz,
    ebNoDb,
    bitrateTermDb,
    linkMarginDb,
  };
}

function render() {
  const values = getValues();
  const result = computeLinkBudget(values);

  dom.heroCn0.textContent = formatters.dbhz(result.compositeCn0DbHz);
  dom.heroMargin.textContent = formatters.db(result.linkMarginDb);
  dom.txEirp.textContent = formatters.dbw(result.txEirpDbw);
  dom.uplinkLoss.textContent = formatters.db(result.uplinkPathLossDb);
  dom.downlinkLoss.textContent = formatters.db(result.downlinkPathLossDb);
  dom.gtValue.textContent = formatters.dbk(result.gtDbPerK);
  dom.cn0Value.textContent = formatters.dbhz(result.compositeCn0DbHz);
  dom.linkMargin.textContent = formatters.db(result.linkMarginDb);
  dom.uplinkFspl.textContent = formatters.db(result.uplinkFsplDb);
  dom.downlinkFspl.textContent = formatters.db(result.downlinkFsplDb);
  dom.otherLosses.textContent = formatters.db(result.otherLossesDb);
  dom.noiseDensity.textContent = formatters.dbwhz(result.noiseDensityDbwPerHz);
  dom.ebNoValue.textContent = formatters.db(result.ebNoDb);
  dom.requiredEbNoValue.textContent = formatters.db(values.requiredEbNoDb);
  dom.bitrateTerm.textContent = formatters.db(result.bitrateTermDb);

  const passing = result.linkMarginDb >= 0;
  dom.statusValue.textContent = passing ? "Pass" : "Fail";
  dom.statusValue.classList.toggle("status-good", passing);
  dom.statusValue.classList.toggle("status-bad", !passing);
}

function resetForm() {
  Object.entries(defaults).forEach(([key, value]) => {
    if (fields[key]) {
      fields[key].value = value;
    }
  });
  render();
}

document.addEventListener("input", (event) => {
  if (event.target.matches("input, select")) {
    render();
  }
});

dom.resetButton.addEventListener("click", resetForm);

resetForm();
