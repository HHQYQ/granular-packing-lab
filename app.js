(function () {
  "use strict";

  const DEFAULTS = Object.freeze({
    materialName: "纯铝",
    density: 2.7,
    shape: "sphere",
    sphereDiameter: 1,
    cubeSide: 1,
    cylinderDiameter: 1,
    cylinderHeight: 1,
    containerShape: "circular",
    containerDiameter: 100,
    containerSide: 100,
    containerLength: 120,
    containerBreadth: 80,
    fillHeight: 100
  });

  const SHAPE_LABELS = { sphere: "球体", cube: "立方体", cylinder: "圆柱体" };

  const MATERIAL_PRESETS = Object.freeze([
    { name: "纯铝", density: 2.70 },
    { name: "316L不锈钢", density: 7.99 },
    { name: "304不锈钢", density: 8.00 },
    { name: "纯银", density: 10.50 },
    { name: "纯钛", density: 4.506 },
    { name: "纯钼", density: 10.20 },
    { name: "纯镁", density: 1.74 },
    { name: "纯锌", density: 7.14 },
    { name: "纯铬", density: 7.15 },
    { name: "纯镍", density: 8.90 },
    { name: "纯钙", density: 1.54 },
    { name: "纯铜", density: 8.96 },
    { name: "纯铁", density: 7.87 },
    { name: "纯钨", density: 19.25 },
    { name: "纯金", density: 19.32 },
    { name: "纯钴", density: 8.90 },
    { name: "纯锡", density: 7.31 },
    { name: "纯铅", density: 11.34 },
    { name: "纯钽", density: 16.65 },
    { name: "纯铌", density: 8.57 },
    { name: "纯锆", density: 6.52 }
  ]);

  function positiveFinite(value) {
    const number = Number(value);
    return Number.isFinite(number) && number > 0 ? number : null;
  }

  function particleDimension(value) {
    const number = Number(value);
    return Number.isFinite(number) && number >= 0.1 ? number : null;
  }

  function packingModel(shape, dimensions) {
    if (shape === "sphere") {
      return { center: 0.555, low: 0.54, high: 0.60, name: "等径球随机松散堆积基准", aspectWarning: false };
    }
    if (shape === "cube") {
      return { center: 0.54, low: 0.53, high: 0.55, name: "等边立方体随机松散堆积实验基准", aspectWarning: false };
    }
    const aspect = dimensions.diameter / dimensions.height;
    const center = (3.3 * aspect) / (1 + 4.920 * aspect + 0.148 * aspect * aspect);
    return {
      center,
      low: Math.max(0, center - 0.03),
      high: Math.min(1, center + 0.03),
      name: `圆柱长径比模型（d/h = ${formatNumber(aspect, 3)}）`,
      aspectWarning: aspect < (1 / 1.3) || aspect > (1 / 0.53),
      aspect
    };
  }

  function particleGeometry(shape, dimensions) {
    if (shape === "sphere") {
      const d = dimensions.diameter;
      return { volume: Math.PI * d ** 3 / 6, maxSpan: d, sizeText: `${formatNumber(d, 3)} mm` };
    }
    if (shape === "cube") {
      const s = dimensions.side;
      return { volume: s ** 3, maxSpan: Math.sqrt(3) * s, sizeText: `${formatNumber(s, 3)} mm` };
    }
    const d = dimensions.diameter;
    const h = dimensions.height;
    return {
      volume: Math.PI * d ** 2 * h / 4,
      maxSpan: Math.sqrt(d ** 2 + h ** 2),
      sizeText: `⌀${formatNumber(d, 3)} × ${formatNumber(h, 3)} mm`
    };
  }

  function confidenceFor(ratio, aspectWarning) {
    if (ratio < 1) {
      return { level: "invalid", label: "不可计算", text: "颗粒最大跨度超过容器最小尺寸，无法可靠装入。" };
    }
    if (ratio < 8) {
      return { level: "low", label: "低可信度", text: "容器壁效应很强，基准堆积率可能出现明显且非单调的偏差。" };
    }
    if (ratio < 50 || aspectWarning) {
      return {
        level: "medium",
        label: "中等可信度",
        text: aspectWarning
          ? "圆柱长径比偏离主要实验区间，且容器或形状效应会扩大不确定性。"
          : "容器壁效应仍可能影响实际堆积率，本工具不施加未经验证的通用修正。"
      };
    }
    return { level: "high", label: "高可信度", text: "容器效应可近似忽略，结果主要受颗粒表面与装填方式影响。" };
  }

  function calculatePacking(input) {
    const density = positiveFinite(input.density);
    const containerShape = input.containerShape || "circular";
    const fillHeight = positiveFinite(input.fillHeight);
    let containerLength;
    let containerBreadth;
    if (containerShape === "circular") {
      containerLength = positiveFinite(input.containerDiameter);
      containerBreadth = containerLength;
    } else if (containerShape === "square") {
      containerLength = positiveFinite(input.containerSide);
      containerBreadth = containerLength;
    } else if (containerShape === "rectangular") {
      containerLength = positiveFinite(input.containerLength);
      containerBreadth = positiveFinite(input.containerBreadth);
    } else {
      throw new Error("不支持的容器类型");
    }
    if (!density || !containerLength || !containerBreadth || !fillHeight) throw new Error("所有数值参数必须为有限正数");

    let dimensions;
    if (input.shape === "sphere") {
      const diameter = particleDimension(input.sphereDiameter);
      if (!diameter) throw new Error("球体直径不能小于 0.1 mm");
      dimensions = { diameter };
    } else if (input.shape === "cube") {
      const side = particleDimension(input.cubeSide);
      if (!side) throw new Error("立方体边长不能小于 0.1 mm");
      dimensions = { side };
    } else if (input.shape === "cylinder") {
      const diameter = particleDimension(input.cylinderDiameter);
      const height = particleDimension(input.cylinderHeight);
      if (!diameter || !height) throw new Error("圆柱体直径和高度均不能小于 0.1 mm");
      dimensions = { diameter, height };
    } else {
      throw new Error("不支持的颗粒形状");
    }

    const model = packingModel(input.shape, dimensions);
    const particle = particleGeometry(input.shape, dimensions);
    const containerVolumeMm3 = containerShape === "circular"
      ? Math.PI * containerLength ** 2 * fillHeight / 4
      : containerLength * containerBreadth * fillHeight;
    const containerVolumeCm3 = containerVolumeMm3 / 1000;
    if (!Number.isFinite(containerVolumeMm3)) throw new Error("输入数值过大，无法可靠计算");

    const ratio = Math.min(containerLength, containerBreadth, fillHeight) / particle.maxSpan;
    const confidence = confidenceFor(ratio, model.aspectWarning);
    if (confidence.level === "invalid") {
      const error = new Error(confidence.text);
      error.code = "PARTICLE_TOO_LARGE";
      throw error;
    }

    const bulk = { center: density * model.center, low: density * model.low, high: density * model.high };
    const solidVolume = { center: containerVolumeCm3 * model.center, low: containerVolumeCm3 * model.low, high: containerVolumeCm3 * model.high };
    const mass = { center: solidVolume.center * density, low: solidVolume.low * density, high: solidVolume.high * density };
    const count = {
      center: solidVolume.center * 1000 / particle.volume,
      low: solidVolume.low * 1000 / particle.volume,
      high: solidVolume.high * 1000 / particle.volume
    };

    const values = [bulk.center, bulk.low, bulk.high, mass.center, count.center];
    if (!values.every(Number.isFinite)) throw new Error("输入数值过大，无法可靠计算");

    return {
      materialName: String(input.materialName || "未命名材料").trim() || "未命名材料",
      density,
      shape: input.shape,
      dimensions,
      model,
      particle,
      containerShape,
      containerDiameter: containerShape === "circular" ? containerLength : null,
      containerSide: containerShape === "square" ? containerLength : null,
      containerLength,
      containerBreadth,
      fillHeight,
      containerVolumeCm3,
      bulk,
      solidVolume,
      voidVolumeCm3: containerVolumeCm3 * (1 - model.center),
      mass,
      count,
      porosity: 1 - model.center,
      ratio,
      confidence
    };
  }

  function formatNumber(value, maximumFractionDigits = 2, minimumFractionDigits = 0) {
    return new Intl.NumberFormat("zh-CN", { maximumFractionDigits, minimumFractionDigits }).format(value);
  }

  function formatMass(grams) {
    if (grams >= 1000000) return `${formatNumber(grams / 1000000, 3)} t`;
    if (grams >= 1000) return `${formatNumber(grams / 1000, 3)} kg`;
    return `${formatNumber(grams, 2)} g`;
  }

  function formatCount(value) {
    if (value >= 1e12) return `≈ ${formatNumber(value / 1e12, 2)} 万亿`;
    if (value >= 1e8) return `≈ ${formatNumber(value / 1e8, 2)} 亿`;
    if (value >= 1e5) return `≈ ${formatNumber(value, 0)}`;
    return `≈ ${formatNumber(value, 0)}`;
  }

  function reportFilename(result) {
    const particleSize = result.shape === "sphere"
      ? `D${formatNumber(result.dimensions.diameter, 3)}mm`
      : result.shape === "cube"
        ? `S${formatNumber(result.dimensions.side, 3)}mm`
        : `D${formatNumber(result.dimensions.diameter, 3)}xH${formatNumber(result.dimensions.height, 3)}mm`;
    const containerSize = result.containerShape === "circular"
      ? `圆柱容器D${formatNumber(result.containerDiameter, 3)}xH${formatNumber(result.fillHeight, 3)}mm`
      : result.containerShape === "square"
        ? `方形容器${formatNumber(result.containerSide, 3)}x${formatNumber(result.containerSide, 3)}xH${formatNumber(result.fillHeight, 3)}mm`
        : `矩形容器${formatNumber(result.containerLength, 3)}x${formatNumber(result.containerBreadth, 3)}xH${formatNumber(result.fillHeight, 3)}mm`;
    const name = `颗粒堆积_${result.materialName}_${SHAPE_LABELS[result.shape]}${particleSize}_${containerSize}_密度${formatNumber(result.density, 4)}`;
    return `${name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-").replace(/\s+/g, "_").slice(0, 150)}.pdf`;
  }

  const api = { DEFAULTS, MATERIAL_PRESETS, positiveFinite, particleDimension, packingModel, particleGeometry, confidenceFor, calculatePacking, reportFilename };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof window !== "undefined") window.PackingCalculator = api;
  if (typeof document === "undefined") return;

  const form = document.getElementById("calculator-form");
  const canvas = document.getElementById("packing-canvas");
  const ctx = canvas.getContext("2d");
  let lastResult = null;
  let animationFrame = 0;
  let particles = [];
  let resizeTimer = 0;

  const fields = {
    materialName: document.getElementById("material-name"),
    density: document.getElementById("material-density"),
    sphereDiameter: document.getElementById("sphere-diameter"),
    cubeSide: document.getElementById("cube-side"),
    cylinderDiameter: document.getElementById("cylinder-diameter"),
    cylinderHeight: document.getElementById("cylinder-height"),
    containerDiameter: document.getElementById("container-diameter"),
    containerSide: document.getElementById("container-side"),
    containerLength: document.getElementById("container-length"),
    containerBreadth: document.getElementById("container-breadth"),
    circularFillHeight: document.getElementById("circular-fill-height"),
    squareFillHeight: document.getElementById("square-fill-height"),
    rectangularFillHeight: document.getElementById("rectangular-fill-height")
  };
  const materialSelect = document.getElementById("material-select");

  function selectedShape() {
    return form.elements.shape.value;
  }

  function selectedContainerShape() {
    return form.elements.containerShape.value;
  }

  function findMaterialPreset(name) {
    const normalized = String(name || "").trim().toLocaleLowerCase("zh-CN");
    return MATERIAL_PRESETS.find((item) => item.name.toLocaleLowerCase("zh-CN") === normalized) || null;
  }

  function populateMaterialPresets() {
    const options = MATERIAL_PRESETS.map((item) => {
      const option = document.createElement("option");
      option.value = item.name;
      option.textContent = `${item.name} — ${item.density} g/cm³`;
      return option;
    });
    const custom = document.createElement("option");
    custom.value = "__custom__";
    custom.textContent = "自定义材料…";
    materialSelect.replaceChildren(...options, custom);
    materialSelect.value = DEFAULTS.materialName;
  }

  function syncMaterialDensity() {
    const preset = findMaterialPreset(fields.materialName.value);
    const hint = document.getElementById("material-binding");
    if (preset) {
      const precision = Number.isInteger(preset.density * 100) ? 2 : 3;
      fields.density.value = preset.density.toFixed(precision);
      hint.textContent = `已关联预设密度 ${fields.density.value} g/cm³（室温典型值）`;
      hint.classList.remove("custom");
    } else {
      hint.textContent = "自定义材料：请同时确认右侧真密度";
      hint.classList.add("custom");
    }
  }

  function handleMaterialSelection() {
    if (materialSelect.value === "__custom__") {
      fields.materialName.hidden = false;
      fields.materialName.value = "";
      document.getElementById("material-binding").textContent = "自定义材料：请输入名称并确认真密度";
      fields.materialName.focus();
    } else {
      fields.materialName.value = materialSelect.value;
      fields.materialName.hidden = true;
      syncMaterialDensity();
    }
    markDirty();
  }

  function readInput() {
    return {
      materialName: fields.materialName.value,
      density: fields.density.value,
      shape: selectedShape(),
      sphereDiameter: fields.sphereDiameter.value,
      cubeSide: fields.cubeSide.value,
      cylinderDiameter: fields.cylinderDiameter.value,
      cylinderHeight: fields.cylinderHeight.value,
      containerShape: selectedContainerShape(),
      containerDiameter: fields.containerDiameter.value,
      containerSide: fields.containerSide.value,
      containerLength: fields.containerLength.value,
      containerBreadth: fields.containerBreadth.value,
      fillHeight: selectedContainerShape() === "square"
        ? fields.squareFillHeight.value
        : selectedContainerShape() === "rectangular"
          ? fields.rectangularFillHeight.value
          : fields.circularFillHeight.value
    };
  }

  function clearErrors() {
    Object.values(fields).forEach((field) => field.classList.remove("invalid"));
    document.querySelectorAll(".field-error").forEach((node) => { node.textContent = ""; });
    const alert = document.getElementById("form-alert");
    alert.hidden = true;
    alert.textContent = "";
  }

  function activeNumericFields(shape) {
    const active = [fields.density];
    if (selectedContainerShape() === "square") active.push(fields.containerSide, fields.squareFillHeight);
    else if (selectedContainerShape() === "rectangular") active.push(fields.containerLength, fields.containerBreadth, fields.rectangularFillHeight);
    else active.push(fields.containerDiameter, fields.circularFillHeight);
    if (shape === "sphere") active.push(fields.sphereDiameter);
    if (shape === "cube") active.push(fields.cubeSide);
    if (shape === "cylinder") active.push(fields.cylinderDiameter, fields.cylinderHeight);
    return active;
  }

  function validateForm() {
    clearErrors();
    let valid = true;
    activeNumericFields(selectedShape()).forEach((field) => {
      const particleField = [fields.sphereDiameter, fields.cubeSide, fields.cylinderDiameter, fields.cylinderHeight].includes(field);
      const fieldValid = particleField ? particleDimension(field.value) : positiveFinite(field.value);
      if (!fieldValid) {
        valid = false;
        field.classList.add("invalid");
        const error = document.getElementById(`${field.id}-error`);
        if (error) error.textContent = particleField ? "颗粒尺寸不能小于 0.1 mm" : "请输入大于 0 的有限数值";
      }
    });
    return valid;
  }

  function showAlert(message) {
    const alert = document.getElementById("form-alert");
    alert.textContent = message;
    alert.hidden = false;
  }

  function updateShapeFields() {
    const shape = selectedShape();
    document.getElementById("sphere-fields").hidden = shape !== "sphere";
    document.getElementById("cube-fields").hidden = shape !== "cube";
    document.getElementById("cylinder-fields").hidden = shape !== "cylinder";
    clearErrors();
  }

  function updateContainerFields() {
    const shape = selectedContainerShape();
    document.getElementById("circular-container-fields").hidden = shape !== "circular";
    document.getElementById("square-container-fields").hidden = shape !== "square";
    document.getElementById("rectangular-container-fields").hidden = shape !== "rectangular";
    clearErrors();
  }

  function setText(id, text) {
    document.getElementById(id).textContent = text;
  }

  function renderResult(result) {
    const model = result.model;
    const containerLabel = result.containerShape === "square" ? "方形容器" : result.containerShape === "rectangular" ? "矩形容器" : "圆柱容器";
    setText("current-material", result.materialName);
    setText("current-density", `${formatNumber(result.density, 3, 2)} g/cm³`);
    setText("result-summary", `${result.particle.sizeText} ${SHAPE_LABELS[result.shape]} · ${containerLabel} · 自然松装`);
    setText("bulk-density", formatNumber(result.bulk.center, 3, 3));
    setText("bulk-density-kg", `${formatNumber(result.bulk.center * 1000, 0)} kg/m³`);
    setText("density-range", `${formatNumber(result.bulk.low, 3, 3)} — ${formatNumber(result.bulk.high, 3, 3)} g/cm³`);

    const marker = ((result.bulk.center - result.bulk.low) / (result.bulk.high - result.bulk.low)) * 100;
    document.getElementById("range-center-marker").style.left = `${Math.max(2, Math.min(98, marker))}%`;

    setText("packing-fraction", `${formatNumber(model.center * 100, 1)}%`);
    setText("packing-range", `范围 ${formatNumber(model.low * 100, 1)}%–${formatNumber(model.high * 100, 1)}%`);
    setText("porosity", `${formatNumber(result.porosity * 100, 1)}%`);
    setText("container-volume", `${formatNumber(result.containerVolumeCm3, 2)} cm³`);
    setText("solid-void-volume", `固体 ${formatNumber(result.solidVolume.center, 2)} · 空隙 ${formatNumber(result.voidVolumeCm3, 2)} cm³`);
    setText("fill-mass", formatMass(result.mass.center));
    setText("fill-mass-range", `范围 ${formatMass(result.mass.low)}–${formatMass(result.mass.high)}`);
    setText("particle-count", formatCount(result.count.center));
    setText("canvas-particle-count", formatCount(result.count.center));
    setText("particle-count-range", `范围 ${formatNumber(result.count.low, 0)}–${formatNumber(result.count.high, 0)}`);
    setText("ratio-display", `尺寸比 ${formatNumber(result.ratio, 1)}`);
    setText("confidence-text", result.confidence.text);
    setText("substitution", `${formatNumber(result.density, 4)} × ${formatNumber(model.center, 4)} = ${formatNumber(result.bulk.center, 4)} g/cm³`);
    setText("particle-volume", `${formatNumber(result.particle.volume, 6)} mm³`);
    setText("model-name", model.name);

    const badge = document.getElementById("confidence-badge");
    badge.className = `confidence ${result.confidence.level}`;
    badge.innerHTML = `<i></i>${result.confidence.label}`;
    const panel = document.getElementById("confidence-panel");
    panel.className = `confidence-panel ${result.confidence.level}`;
    setText("confidence-title", result.confidence.label.replace("可信度", ""));
    setText("confidence-detail", `容器最小尺寸约为颗粒最大跨度的 ${formatNumber(result.ratio, 1)} 倍。${result.confidence.text}`);

    const list = document.getElementById("uncertainty-list");
    const extra = model.aspectWarning ? "圆柱长径比偏离主要松散堆积实验区间" : "未计入湿度、静电、黏附与氧化层";
    list.innerHTML = `<li>颗粒被视为同材质、同尺寸且无破损</li><li>${extra}</li><li>生产用途应使用实测松装密度校准</li>`;
  }

  function hashSeed(input) {
    const text = JSON.stringify(input);
    let hash = 2166136261;
    for (let i = 0; i < text.length; i += 1) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
  }

  function seededRandom(seed) {
    let state = seed || 1;
    return function () {
      state += 0x6D2B79F5;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(rect.width * ratio));
    canvas.height = Math.max(1, Math.round(rect.height * ratio));
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (lastResult) startAnimation(lastResult, true);
  }

  function buildParticles(result) {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const rand = seededRandom(hashSeed({
      shape: result.shape,
      d: result.dimensions,
      container: [result.containerShape, result.containerLength, result.containerBreadth, result.fillHeight],
      density: result.density
    }));
    const vessel = { left: w * .17, right: w * .83, top: h * .11, bottom: h * .89 };
    const vesselWidth = vessel.right - vessel.left;
    const target = Math.max(60, Math.min(200, Math.round(118 + result.model.center * 105)));
    const vesselHeight = vessel.bottom - vessel.top;
    const baseSize = Math.max(9, Math.min(27, Math.sqrt((vesselWidth * vesselHeight) / target) * .92));
    const built = [];
    const rowHeight = baseSize * (result.shape === "sphere" ? .82 : .9);
    const cols = Math.max(8, Math.floor(vesselWidth / (baseSize * 1.08)));

    for (let i = 0; i < target; i += 1) {
      const row = Math.floor(i / cols);
      const col = i % cols;
      const jitterX = (rand() - .5) * baseSize * .38;
      const jitterY = (rand() - .5) * rowHeight * .22;
      const offset = row % 2 ? baseSize * .48 : 0;
      const x = Math.min(vessel.right - baseSize * .55, vessel.left + baseSize * .65 + col * baseSize * 1.08 + offset + jitterX);
      const finalY = vessel.bottom - baseSize * .56 - row * rowHeight + jitterY;
      if (finalY < vessel.top + baseSize) break;
      built.push({
        x,
        y: vessel.top - baseSize * (2 + rand() * 15),
        finalY,
        size: baseSize * (.80 + rand() * .22),
        angle: (rand() - .5) * 1.15,
        delay: i * 10 + rand() * 120,
        hue: rand(),
        settled: false
      });
    }
    return { items: built, vessel };
  }

  function drawParticle(particle, shape) {
    const { x, y, size, angle, hue } = particle;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    const color = hue > .82 ? "#f08a58" : hue > .56 ? "#d96139" : "#ee7143";
    ctx.fillStyle = color;
    ctx.strokeStyle = "rgba(255, 229, 207, .72)";
    ctx.lineWidth = 0.8;
    if (shape === "sphere") {
      const gradient = ctx.createRadialGradient(-size * .2, -size * .25, 1, 0, 0, size * .55);
      gradient.addColorStop(0, "#ffb080");
      gradient.addColorStop(.45, color);
      gradient.addColorStop(1, "#a83f2a");
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(0, 0, size * .48, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (shape === "cube") {
      ctx.fillRect(-size * .43, -size * .43, size * .86, size * .86);
      ctx.strokeRect(-size * .43, -size * .43, size * .86, size * .86);
      ctx.beginPath();
      ctx.moveTo(-size * .43, -size * .43);
      ctx.lineTo(-size * .15, -size * .2);
      ctx.lineTo(size * .43, -size * .43);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.ellipse(0, 0, size * .52, size * .32, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-size * .45, -size * .2);
      ctx.lineTo(-size * .45, size * .2);
      ctx.ellipse(0, size * .2, size * .45, size * .25, 0, Math.PI, 0, true);
      ctx.lineTo(size * .45, -size * .2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawScene(result, elapsed, staticFrame) {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    ctx.clearRect(0, 0, w, h);
    const vessel = particles.vessel;

    ctx.save();
    ctx.strokeStyle = "rgba(183, 226, 219, .6)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(vessel.left, vessel.top);
    ctx.lineTo(vessel.left, vessel.bottom);
    if (result.containerShape !== "circular") ctx.lineTo(vessel.right, vessel.bottom);
    else ctx.quadraticCurveTo(w * .5, vessel.bottom + h * .035, vessel.right, vessel.bottom);
    ctx.lineTo(vessel.right, vessel.top);
    ctx.stroke();
    ctx.setLineDash([3, 6]);
    ctx.strokeStyle = "rgba(183, 226, 219, .16)";
    for (let i = 1; i < 5; i += 1) {
      const y = vessel.top + ((vessel.bottom - vessel.top) * i / 5);
      ctx.beginPath(); ctx.moveTo(vessel.left, y); ctx.lineTo(vessel.right, y); ctx.stroke();
    }
    ctx.restore();

    let allSettled = true;
    particles.items.forEach((particle) => {
      if (staticFrame) particle.y = particle.finalY;
      else if (elapsed > particle.delay && particle.y < particle.finalY) {
        const progress = Math.min(1, (elapsed - particle.delay) / 650);
        const eased = 1 - (1 - progress) ** 3;
        const startY = vessel.top - particle.size * 5;
        particle.y = startY + (particle.finalY - startY) * eased;
      }
      if (particle.y < particle.finalY - .1) allSettled = false;
      drawParticle(particle, result.shape);
    });

    ctx.fillStyle = "rgba(211, 236, 231, .54)";
    ctx.font = "10px system-ui";
    ctx.fillText(`φ ≈ ${formatNumber(result.model.center * 100, 1)}%`, vessel.left, vessel.top - 18);
    ctx.textAlign = "right";
    const containerName = result.containerShape === "square" ? "方形" : result.containerShape === "rectangular" ? "矩形" : "圆柱";
    ctx.fillText(`${containerName} · ${SHAPE_LABELS[result.shape]} · 示意`, vessel.right, vessel.top - 18);
    ctx.textAlign = "left";
    return allSettled;
  }

  function startAnimation(result, staticFrame = false) {
    cancelAnimationFrame(animationFrame);
    particles = buildParticles(result);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || staticFrame) {
      drawScene(result, 99999, true);
      return;
    }
    const started = performance.now();
    function frame(now) {
      const settled = drawScene(result, now - started, false);
      if (!settled) animationFrame = requestAnimationFrame(frame);
    }
    animationFrame = requestAnimationFrame(frame);
  }

  function createPdfBlobFromJpeg(jpegBytes, width, height) {
    const encoder = new TextEncoder();
    const parts = [];
    const offsets = [0];
    let length = 0;
    const append = (value) => {
      const bytes = typeof value === "string" ? encoder.encode(value) : value;
      parts.push(bytes);
      length += bytes.length;
    };
    const object = (number, bodyParts) => {
      offsets[number] = length;
      append(`${number} 0 obj\n`);
      bodyParts.forEach(append);
      append("\nendobj\n");
    };

    append("%PDF-1.4\n");
    object(1, ["<< /Type /Catalog /Pages 2 0 R >>"]);
    object(2, ["<< /Type /Pages /Kids [3 0 R] /Count 1 >>"]);
    object(3, ["<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>"]);
    object(4, [
      `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`,
      jpegBytes,
      "\nendstream"
    ]);
    const content = "q\n595.28 0 0 841.89 0 0 cm\n/Im0 Do\nQ";
    object(5, [`<< /Length ${encoder.encode(content).length} >>\nstream\n${content}\nendstream`]);

    const xrefOffset = length;
    append("xref\n0 6\n0000000000 65535 f \n");
    for (let i = 1; i <= 5; i += 1) append(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
    append(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);
    return new Blob(parts, { type: "application/pdf" });
  }

  function createReportCanvas(result) {
    const report = document.createElement("canvas");
    report.width = 1240;
    report.height = 1754;
    const pdf = report.getContext("2d");
    const colors = { ink: "#102226", muted: "#647377", teal: "#0e746d", tealDark: "#07554f", soft: "#dceee9", line: "#d8ddd8", paper: "#fffdf7", orange: "#ee7143" };
    const left = 86;
    const right = report.width - 86;
    const contentWidth = right - left;

    pdf.fillStyle = colors.paper;
    pdf.fillRect(0, 0, report.width, report.height);
    pdf.fillStyle = colors.teal;
    pdf.fillRect(0, 0, report.width, 22);

    function text(value, x, y, size = 24, color = colors.ink, weight = 400, align = "left") {
      pdf.fillStyle = color;
      pdf.font = `${weight} ${size}px "Microsoft YaHei", "Noto Sans SC", sans-serif`;
      pdf.textAlign = align;
      pdf.textBaseline = "alphabetic";
      pdf.fillText(String(value), x, y);
    }

    function line(y) {
      pdf.strokeStyle = colors.line;
      pdf.lineWidth = 2;
      pdf.beginPath();
      pdf.moveTo(left, y);
      pdf.lineTo(right, y);
      pdf.stroke();
    }

    function sectionTitle(index, title, y) {
      text(index, left, y, 18, colors.orange, 700);
      text(title, left + 42, y, 30, colors.ink, 700);
      line(y + 22);
    }

    function rows(items, x, y, width, rowHeight = 54) {
      items.forEach(([label, value], index) => {
        const rowY = y + index * rowHeight;
        text(label, x, rowY, 18, colors.muted, 400);
        let valueSize = 20;
        const availableWidth = width - 155;
        pdf.font = `600 ${valueSize}px "Microsoft YaHei", "Noto Sans SC", sans-serif`;
        while (valueSize > 13 && pdf.measureText(String(value)).width > availableWidth) {
          valueSize -= 1;
          pdf.font = `600 ${valueSize}px "Microsoft YaHei", "Noto Sans SC", sans-serif`;
        }
        text(value, x + width, rowY, valueSize, colors.ink, 600, "right");
        pdf.strokeStyle = colors.line;
        pdf.lineWidth = 1;
        pdf.beginPath();
        pdf.moveTo(x, rowY + 17);
        pdf.lineTo(x + width, rowY + 17);
        pdf.stroke();
      });
    }

    function metricCard(x, y, width, height, label, value, note, accent = false) {
      pdf.fillStyle = accent ? colors.soft : "#ffffff";
      pdf.strokeStyle = accent ? "#9fc8bf" : colors.line;
      pdf.lineWidth = 2;
      pdf.fillRect(x, y, width, height);
      pdf.strokeRect(x, y, width, height);
      text(label, x + 24, y + 38, 17, colors.muted, 600);
      text(value, x + 24, y + 88, 30, accent ? colors.tealDark : colors.ink, 700);
      text(note, x + 24, y + 122, 15, colors.muted, 400);
    }

    function wrapped(value, x, y, maxWidth, lineHeight, size = 18, color = colors.muted, maxLines = 3) {
      pdf.font = `400 ${size}px "Microsoft YaHei", "Noto Sans SC", sans-serif`;
      const chars = Array.from(String(value));
      const lines = [];
      let current = "";
      chars.forEach((char) => {
        if (pdf.measureText(current + char).width > maxWidth && current) {
          if (/[，。；：！？、）】]/.test(char)) {
            lines.push(current + char);
            current = "";
          } else {
            lines.push(current);
            current = char;
          }
        } else current += char;
      });
      if (current) lines.push(current);
      lines.slice(0, maxLines).forEach((item, index) => text(item, x, y + index * lineHeight, size, color));
    }

    const containerName = result.containerShape === "square" ? "方形容器" : result.containerShape === "rectangular" ? "矩形容器" : "圆柱容器";
    const particleDimensions = result.shape === "sphere"
      ? `直径 ${formatNumber(result.dimensions.diameter, 3)} mm`
      : result.shape === "cube"
        ? `边长 ${formatNumber(result.dimensions.side, 3)} mm`
        : `直径 ${formatNumber(result.dimensions.diameter, 3)} mm / 高度 ${formatNumber(result.dimensions.height, 3)} mm`;
    const containerDimensions = result.containerShape === "circular"
      ? `${formatNumber(result.containerDiameter, 3)} × ${formatNumber(result.fillHeight, 3)} mm（直径 × 高）`
      : result.containerShape === "square"
        ? `${formatNumber(result.containerSide, 3)} × ${formatNumber(result.fillHeight, 3)} mm（边长 × 高）`
        : `${formatNumber(result.containerLength, 3)} × ${formatNumber(result.containerBreadth, 3)} × ${formatNumber(result.fillHeight, 3)} mm`;

    text("PARTICLE PACKING LAB", left, 84, 17, colors.teal, 700);
    text("颗粒堆积实验报告", left, 148, 50, colors.ink, 700);
    text(new Date().toLocaleString("zh-CN", { hour12: false }), right, 84, 16, colors.muted, 400, "right");
    text(`${result.materialName} · ${result.particle.sizeText} ${SHAPE_LABELS[result.shape]} · ${containerName}`, left, 191, 21, colors.muted);

    sectionTitle("01", "输入参数", 259);
    rows([
      ["材料名称", result.materialName],
      ["材料真密度", `${formatNumber(result.density, 4)} g/cm³`],
      ["颗粒形状", SHAPE_LABELS[result.shape]],
      ["颗粒尺寸", particleDimensions]
    ], left, 322, 480);
    rows([
      ["容器类型", containerName],
      ["容器尺寸", containerDimensions],
      ["容器体积", `${formatNumber(result.containerVolumeCm3, 2)} cm³`],
      ["单颗粒体积", `${formatNumber(result.particle.volume, 6)} mm³`]
    ], left + 588, 322, 480);

    sectionTitle("02", "核心结果", 585);
    pdf.fillStyle = colors.teal;
    pdf.fillRect(left, 630, 500, 190);
    text("松散堆积密度", left + 32, 675, 18, "rgba(255,255,255,.75)", 600);
    text(formatNumber(result.bulk.center, 3, 3), left + 32, 752, 60, "#ffffff", 700);
    text("g/cm³", left + 370, 752, 20, "#ffffff", 600);
    text(`${formatNumber(result.bulk.center * 1000, 0)} kg/m³`, left + 32, 790, 17, "rgba(255,255,255,.72)");
    pdf.fillStyle = "#f7f4e9";
    pdf.fillRect(left + 520, 630, contentWidth - 520, 190);
    text("工程参考范围", left + 550, 675, 18, colors.muted, 600);
    text(`${formatNumber(result.bulk.low, 3, 3)} - ${formatNumber(result.bulk.high, 3, 3)} g/cm³`, left + 550, 733, 31, colors.ink, 700);
    text(`模型：${result.model.name}`, left + 550, 785, 16, colors.muted);

    const gap = 18;
    const cardWidth = (contentWidth - gap * 2) / 3;
    metricCard(left, 844, cardWidth, 148, "松散堆积率", `${formatNumber(result.model.center * 100, 1)}%`, `范围 ${formatNumber(result.model.low * 100, 1)}% - ${formatNumber(result.model.high * 100, 1)}%`, true);
    metricCard(left + cardWidth + gap, 844, cardWidth, 148, "孔隙率", `${formatNumber(result.porosity * 100, 1)}%`, `空隙体积 ${formatNumber(result.voidVolumeCm3, 2)} cm³`);
    metricCard(left + (cardWidth + gap) * 2, 844, cardWidth, 148, "预计装填质量", formatMass(result.mass.center), `${formatMass(result.mass.low)} - ${formatMass(result.mass.high)}`);
    metricCard(left, 1010, cardWidth, 148, "预计颗粒数量", formatCount(result.count.center), `${formatNumber(result.count.low, 0)} - ${formatNumber(result.count.high, 0)}`);
    metricCard(left + cardWidth + gap, 1010, cardWidth, 148, "固体体积", `${formatNumber(result.solidVolume.center, 2)} cm³`, `容器体积 ${formatNumber(result.containerVolumeCm3, 2)} cm³`);
    metricCard(left + (cardWidth + gap) * 2, 1010, cardWidth, 148, "尺寸比 / 可信度", `${formatNumber(result.ratio, 1)} / ${result.confidence.label}`, "容器最小尺寸 / 颗粒最大跨度");

    sectionTitle("03", "计算依据与边界", 1232);
    text("密度换算", left, 1295, 17, colors.muted, 600);
    text(`${formatNumber(result.density, 4)} × ${formatNumber(result.model.center, 4)} = ${formatNumber(result.bulk.center, 4)} g/cm³`, left, 1340, 27, colors.tealDark, 700);
    text("可信度说明", left + 588, 1295, 17, colors.muted, 600);
    wrapped(result.confidence.text, left + 588, 1335, 480, 29, 18, colors.ink, 3);

    pdf.fillStyle = "#f3f1e9";
    pdf.fillRect(left, 1425, contentWidth, 166);
    text("使用说明", left + 26, 1464, 18, colors.ink, 700);
    wrapped("本报告为同材质、同尺寸、无破损规则颗粒的自然松装工程估算。结果未计入湿度、静电、黏附、氧化层及实际装填工艺影响；生产用途应使用实测松装密度校准。", left + 26, 1503, contentWidth - 52, 30, 18, colors.muted, 3);
    line(1644);
    text("颗粒堆积实验室", left, 1688, 17, colors.ink, 700);
    text("A4 · 单页数据与结果导出", right, 1688, 16, colors.muted, 400, "right");
    return report;
  }

  async function exportPdf() {
    if (!validateForm()) {
      showAlert("请先修正输入参数，再导出 PDF。 ");
      return;
    }
    try {
      const result = calculatePacking(readInput());
      lastResult = result;
      renderResult(result);
      const button = document.getElementById("export-pdf-button");
      button.disabled = true;
      button.textContent = "正在生成…";
      const report = createReportCanvas(result);
      const jpeg = await new Promise((resolve, reject) => report.toBlob((blob) => blob ? resolve(blob) : reject(new Error("无法生成报告图像")), "image/jpeg", 0.94));
      const pdfBlob = createPdfBlobFromJpeg(new Uint8Array(await jpeg.arrayBuffer()), report.width, report.height);
      const url = URL.createObjectURL(pdfBlob);
      const link = document.createElement("a");
      link.href = url;
      link.download = reportFilename(result);
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      button.textContent = "导出 PDF";
      button.disabled = false;
    } catch (error) {
      const button = document.getElementById("export-pdf-button");
      button.textContent = "导出 PDF";
      button.disabled = false;
      showAlert(error.message || "PDF 生成失败，请稍后重试。 ");
    }
  }

  function runCalculation(event) {
    if (event) event.preventDefault();
    if (!validateForm()) {
      showAlert("请检查标红的输入项；结果仍保留上一次有效计算。 ");
      return;
    }
    try {
      const result = calculatePacking(readInput());
      lastResult = result;
      renderResult(result);
      startAnimation(result);
      clearDirty();
    } catch (error) {
      showAlert(error.message || "无法完成计算，请检查输入参数。 ");
    }
  }

  function markDirty() {
    const button = document.getElementById("calculate-button");
    button.classList.add("pending");
    button.querySelector("span").textContent = "参数已修改 · 重新估算";
    const exportButton = document.getElementById("export-pdf-button");
    exportButton.disabled = true;
    exportButton.title = "请先重新估算，再导出本次结果";
  }

  function clearDirty() {
    const button = document.getElementById("calculate-button");
    button.classList.remove("pending");
    button.querySelector("span").textContent = "重新估算";
    const exportButton = document.getElementById("export-pdf-button");
    exportButton.disabled = false;
    exportButton.removeAttribute("title");
  }

  function resetForm() {
    fields.materialName.value = DEFAULTS.materialName;
    fields.density.value = DEFAULTS.density;
    fields.sphereDiameter.value = DEFAULTS.sphereDiameter;
    fields.cubeSide.value = DEFAULTS.cubeSide;
    fields.cylinderDiameter.value = DEFAULTS.cylinderDiameter;
    fields.cylinderHeight.value = DEFAULTS.cylinderHeight;
    fields.containerDiameter.value = DEFAULTS.containerDiameter;
    fields.containerSide.value = DEFAULTS.containerSide;
    fields.containerLength.value = DEFAULTS.containerLength;
    fields.containerBreadth.value = DEFAULTS.containerBreadth;
    fields.circularFillHeight.value = DEFAULTS.fillHeight;
    fields.squareFillHeight.value = DEFAULTS.fillHeight;
    fields.rectangularFillHeight.value = DEFAULTS.fillHeight;
    materialSelect.value = DEFAULTS.materialName;
    fields.materialName.hidden = true;
    form.querySelector(`[name="shape"][value="${DEFAULTS.shape}"]`).checked = true;
    form.querySelector(`[name="containerShape"][value="${DEFAULTS.containerShape}"]`).checked = true;
    syncMaterialDensity();
    updateShapeFields();
    updateContainerFields();
    markDirty();
  }

  form.addEventListener("submit", runCalculation);
  form.querySelectorAll('[name="shape"]').forEach((radio) => radio.addEventListener("change", () => {
    updateShapeFields();
    markDirty();
  }));
  form.querySelectorAll('[name="containerShape"]').forEach((radio) => radio.addEventListener("change", () => {
    updateContainerFields();
    markDirty();
  }));
  fields.materialName.addEventListener("input", syncMaterialDensity);
  fields.materialName.addEventListener("change", syncMaterialDensity);
  materialSelect.addEventListener("change", handleMaterialSelection);
  Object.values(fields).forEach((field) => field.addEventListener("input", () => {
    const particleField = [fields.sphereDiameter, fields.cubeSide, fields.cylinderDiameter, fields.cylinderHeight].includes(field);
    const corrected = particleField ? particleDimension(field.value) : positiveFinite(field.value);
    if (field.classList.contains("invalid") && corrected) {
      field.classList.remove("invalid");
      const error = document.getElementById(`${field.id}-error`);
      if (error) error.textContent = "";
    }
    markDirty();
  }));
  document.getElementById("replay-button").addEventListener("click", () => { if (lastResult) startAnimation(lastResult); });
  document.getElementById("reset-button").addEventListener("click", resetForm);
  document.getElementById("export-pdf-button").addEventListener("click", exportPdf);
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(resizeCanvas, 120);
  });

  populateMaterialPresets();
  syncMaterialDensity();
  updateShapeFields();
  updateContainerFields();
  resizeCanvas();
  runCalculation();
})();
