# 颗粒堆积实验室

一个在浏览器中运行的规则颗粒松散堆积工程估算工具。输入材料、颗粒尺寸和容器尺寸后，可估算松散堆积密度、孔隙率、装料质量及颗粒数量，并生成可下载的单页 PDF 报告。

> 本项目用于工程初步估算，不能替代材料实测数据或三维离散元（DEM）仿真。

## 功能

- 21 种常用金属及合金密度预设，也可输入自定义材料和真密度
- 支持球体、立方体和圆柱体颗粒
- 支持圆柱、方形和矩形容器
- 计算松散堆积密度、堆积率、孔隙率、固体/空隙体积、装料质量和颗粒数量
- 根据容器与颗粒尺寸比给出结果可信度及壁效应提示
- 提供颗粒落料动画；动画仅用于解释，不参与计算
- 可在浏览器中直接导出 A4 单页 PDF 报告
- 纯前端运行，无服务端依赖，不上传输入数据

## 快速开始

项目不需要安装依赖或执行构建。

```bash
git clone https://github.com/HHQYQ/packing.git
cd packing
```

直接用浏览器打开 `index.html` 即可。在 Windows PowerShell 中也可以运行：

```powershell
Start-Process .\index.html
```

如果希望通过本地静态服务器访问，并且已经安装 Node.js，可以运行：

```bash
npx --yes serve .
```

按照终端显示的地址在浏览器中打开页面。`serve` 会在首次运行时由 npm 下载，不属于本项目依赖。

## 使用方法

1. 从预设中选择材料，或输入自定义材料名称和真密度。
2. 选择颗粒形状并填写尺寸，颗粒尺寸不得小于 `0.1 mm`。
3. 选择容器类型，填写内部尺寸和装填高度。
4. 查看自动更新的计算结果、工程参考范围和可信度说明。
5. 如需留档，点击“导出 PDF”生成报告。

## 计算模型

松散堆积密度按下式计算：

```text
ρ_bulk = ρ_material × φ
```

其中 `ρ_material` 为材料真密度，`φ` 为相应形状模型的松散堆积率。

| 颗粒形状 | 中心堆积率 | 工程参考范围 | 模型 |
| --- | ---: | ---: | --- |
| 等径球体 | 55.5% | 54.0%–60.0% | 随机松散堆积基准 |
| 等边立方体 | 54.0% | 53.0%–55.0% | 随机松散堆积实验基准 |
| 圆柱体 | 随长径比变化 | 中心值 ± 3 个百分点 | 基于 `d/h` 的经验模型 |

工具还会计算容器最小尺寸与颗粒最大跨度的比值，用于提示壁效应和模型可信度。窄容器中的实际堆积率可能呈非单调变化，因此本项目不会对结果施加未经验证的通用壁效应修正。

## 模型边界

本工具假设颗粒：

- 材质、尺寸和形状一致；
- 无破损、无黏附，处于自然松装状态；
- 不受湿度、静电、氧化层和实际装填工艺影响。

材料预设使用室温典型密度。合金成分、制备状态或温度变化时，请使用实测真密度覆盖预设值。用于生产决策前，应使用实测松装密度校准结果。

## 项目结构

```text
packing/
├── index.html   # 页面结构和内容
├── styles.css   # 响应式界面样式
└── app.js       # 计算、校验、动画和 PDF 导出逻辑
```

## 参考资料

- [Royal Society of Chemistry Periodic Table](https://periodic-table.rsc.org/)：元素密度资料
- [Sandvik Osprey 316L](https://www.metalpowder.sandvik/en/products/metal-powder-alloys/austenitic-stainless-steel/osprey-316l/)：316L 材料数据
- [Random loose packings of uniform spheres](https://research.ibm.com/publications/random-loose-packings-of-uniform-spheres-and-the-dilatancy-onset)：球形颗粒随机松散堆积研究
- [Dense packings of polyhedra](https://pubmed.ncbi.nlm.nih.gov/21230669/)：规则多面体实验
- [圆柱长径比模型](https://pure.tue.nl/ws/portalfiles/portal/347594205/ufn245d.pdf)
- [容器壁效应综述](https://scielo.org.mx/pdf/rmfe/v61n1/v61n1a5.pdf)

## 浏览器支持

建议使用最新版本的 Chrome、Edge、Firefox 或 Safari。PDF 导出依赖 Canvas、Blob 和浏览器下载 API。
