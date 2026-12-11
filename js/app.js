
/* ==================================================
   DFW Logistics Site Selection
   Geospatial Supply Chain Analytics
   ArcGIS Maps SDK for JavaScript 4.34
   ================================================== */

require([

  "esri/Map",
  "esri/views/MapView",
  "esri/layers/GeoJSONLayer",
  "esri/layers/FeatureLayer",
  "esri/layers/GraphicsLayer",
  "esri/Graphic",

  "esri/widgets/Swipe",
  "esri/widgets/DistanceMeasurement2D",
  "esri/widgets/FeatureTable",
  "esri/widgets/ScaleBar",
  "esri/widgets/Home",

  "esri/smartMapping/renderers/color"

], function (

  Map,
  MapView,
  GeoJSONLayer,
  FeatureLayer,
  GraphicsLayer,
  Graphic,

  Swipe,
  DistanceMeasurement2D,
  FeatureTable,
  ScaleBar,
  Home,

  colorRendererCreator

) {

  const dataPath = "data/processed/";
  const $ = id => document.getElementById(id);


  // ------------------------------------------------
  // Application state
  // ------------------------------------------------

  let candidates;
  let originalFeatures = [];
  let currentResults = null;
  let appliedWeights = null;

  let swipe = null;
  let measurement = null;
  let featureTable = null;

  let activeTool = null;
  let comparisonState = null;

  let analysisBusy = false;
  let ready = false;


  // ------------------------------------------------
  // Planning scenarios
  // ------------------------------------------------

  const scenarios = {

    default: {
      highway: 40,
      market: 20,
      workforce: 15,
      flood: 25
    },

    balanced: {
      highway: 25,
      market: 25,
      workforce: 25,
      flood: 25
    },

    transport: {
      highway: 60,
      market: 15,
      workforce: 10,
      flood: 15
    },

    market: {
      highway: 25,
      market: 50,
      workforce: 10,
      flood: 15
    },

    workforce: {
      highway: 25,
      market: 15,
      workforce: 45,
      flood: 15
    },

    flood: {
      highway: 25,
      market: 15,
      workforce: 10,
      flood: 50
    }

  };


  // ------------------------------------------------
  // Cartographic symbology
  // ------------------------------------------------

  const suitabilityColors = {

    "Very Low": "#B78A73",
    "Low": "#D9B9A5",
    "Moderate": "#E8E3C8",
    "High": "#ADC2A3",
    "Very High": "#526B55",
    "Unclassified": "#A5A8A1"

  };

  function pointSymbol(color) {

    return {

      type: "simple-marker",
      style: "circle",

      color: color,
      size: 9,

      outline: {
        color: "#303D35",
        width: 0.6
      }

    };

  }

  const suitabilityRenderer = {

    type: "unique-value",
    field: "suitability_class",

    defaultSymbol: pointSymbol("#A5A8A1"),

    uniqueValueInfos: Object.entries(
      suitabilityColors
    ).map(([label, color]) => ({

      value: label,
      label: label,
      symbol: pointSymbol(color)

    }))

  };


  // ------------------------------------------------
  // Geographic layers
  // ------------------------------------------------

  const boundaries = new GeoJSONLayer({

    url: dataPath + "dfw_tracts.geojson",
    title: "Census tract boundaries",

    renderer: {

      type: "simple",

      symbol: {

        type: "simple-fill",
        color: [0, 0, 0, 0],

        outline: {
          color: [104, 110, 100, 0.35],
          width: 0.5
        }

      }

    }

  });


  const highways = new GeoJSONLayer({

    url: dataPath + "dfw_primary_roads.geojson",
    title: "Primary highways",

    renderer: {

      type: "simple",

      symbol: {

        type: "simple-line",
        color: "#B78A73",
        width: 1.5

      }

    },

    popupTemplate: {

      title: "{FULLNAME}",
      content: "Primary transportation network."

    }

  });


  const population = new GeoJSONLayer({

    url: dataPath + "dfw_demographics.geojson",
    title: "Population density",

    visible: false,
    opacity: 0.80,

    popupTemplate: {

      title: "Census tract {GEOID}",

      content: [{

        type: "fields",

        fieldInfos: [

          {
            fieldName: "county_name",
            label: "County"
          },

          {
            fieldName: "total_population",
            label: "Total population"
          },

          {
            fieldName: "population_density",
            label: "People per square mile",
            format: {
              digitSeparator: true,
              places: 1
            }
          }

        ]

      }]

    }

  });


  const workforce = new GeoJSONLayer({

    url: dataPath + "dfw_demographics.geojson",
    title: "Working-age population density",

    visible: false,
    opacity: 0.80,

    popupTemplate: {

      title: "Census tract {GEOID}",

      content: [{

        type: "fields",

        fieldInfos: [

          {
            fieldName: "county_name",
            label: "County"
          },

          {
            fieldName: "working_age_population",
            label: "Population aged 18–64"
          },

          {
            fieldName: "workforce_density",
            label: "Working-age people per square mile",

            format: {
              digitSeparator: true,
              places: 1
            }
          }

        ]

      }]

    }

  });


  // Top ten highlighting layer

  const topCandidatesLayer = new GraphicsLayer({

    title: "Top ten candidates",
    listMode: "hide"

  });


  // ------------------------------------------------
  // Initialize map
  // ------------------------------------------------

  const map = new Map({

    basemap: "gray-vector",

    layers: [

      population,
      workforce,
      boundaries,
      highways,
      topCandidatesLayer

    ]

  });


  const view = new MapView({

    container: "mapView",

    map: map,

    center: [-96.97, 32.95],
    zoom: 9,

    constraints: {
      snapToZoom: false
    }

  });


  view.ui.add(
    new Home({ view: view }),
    "top-left"
  );

  view.ui.add(
    new ScaleBar({
      view: view,
      unit: "dual"
    }),
    "bottom-left"
  );


  // ------------------------------------------------
  // Candidate popup
  // ------------------------------------------------

  const candidatePopup = {

    title: "Candidate {site_id}",

    content: [{

      type: "fields",

      fieldInfos: [

        {
          fieldName: "rank",
          label: "Rank"
        },

        {
          fieldName: "county_name",
          label: "County"
        },

        {
          fieldName: "suitability_score",
          label: "Suitability score",
          format: { places: 2 }
        },

        {
          fieldName: "suitability_class",
          label: "Classification"
        },

        {
          fieldName: "nearest_highway",
          label: "Nearest highway"
        },

        {
          fieldName: "highway_distance_miles",
          label: "Highway distance (mi)",
          format: { places: 2 }
        },

        {
          fieldName: "population_density",
          label: "People per square mile",

          format: {
            places: 1,
            digitSeparator: true
          }
        },

        {
          fieldName: "workforce_density",
          label: "Working-age people per square mile",

          format: {
            places: 1,
            digitSeparator: true
          }
        },

        {
          fieldName: "flood_status",
          label: "Flood classification"
        }

      ]

    }]

  };


  // ------------------------------------------------
  // Load candidate dataset
  // ------------------------------------------------

  async function loadCandidates() {

    const response = await fetch(

      dataPath + "candidate_suitability.geojson"

    );

    if (!response.ok) {

      throw new Error(
        "Candidate data could not be loaded."
      );

    }

    const geojson = await response.json();


    originalFeatures = geojson.features.map(

      (feature, index) => new Graphic({

        geometry: {

          type: "point",

          longitude: feature.geometry.coordinates[0],
          latitude: feature.geometry.coordinates[1],

          spatialReference: { wkid: 4326 }

        },

        attributes: {

          ...feature.properties,

          OBJECTID: index + 1

        }

      })

    );


    const stringFields = [

      "site_id",
      "GEOID",
      "county_name",
      "nearest_highway",
      "flood_status",
      "suitability_class"

    ];

    const numericFields = [

      "latitude",
      "longitude",

      "highway_distance_miles",
      "population_density",
      "workforce_density",

      "highway_score",
      "market_score",
      "workforce_score",
      "flood_score",
      "suitability_score"

    ];


    const fields = [

      {
        name: "OBJECTID",
        alias: "Object ID",
        type: "oid"
      },

      {
        name: "rank",
        alias: "Rank",
        type: "integer"
      },

      ...stringFields.map(name => ({

        name: name,
        alias: name.replace(/_/g, " "),
        type: "string"

      })),

      ...numericFields.map(name => ({

        name: name,
        alias: name.replace(/_/g, " "),
        type: "double"

      }))

    ];


    candidates = new FeatureLayer({

      title: "Candidate suitability",

      source: originalFeatures.map(
        feature => feature.clone()
      ),

      fields: fields,

      objectIdField: "OBJECTID",
      geometryType: "point",

      spatialReference: { wkid: 4326 },

      renderer: suitabilityRenderer,
      popupTemplate: candidatePopup

    });

    map.add(candidates);

    map.reorder(
      topCandidatesLayer,
      map.layers.length - 1
    );

    await candidates.load();

  }


  // ------------------------------------------------
  // Configure demographic symbology
  // ------------------------------------------------

  async function configureDemographics() {

    await Promise.all([

      population.load(),
      workforce.load()

    ]);

    const populationResult =
      await colorRendererCreator
        .createClassBreaksRenderer({

          layer: population,
          view: view,

          field: "population_density",

          classificationMethod: "quantile",
          numClasses: 5,
          theme: "high-to-low"

        });

    population.renderer =
      populationResult.renderer;


    const workforceResult =
      await colorRendererCreator
        .createClassBreaksRenderer({

          layer: workforce,
          view: view,

          field: "workforce_density",

          classificationMethod: "quantile",
          numClasses: 5,
          theme: "high-to-low"

        });

    workforce.renderer =
      workforceResult.renderer;


    // Apply restrained demographic palettes

    const populationColors = [

      "#ECE8DF",
      "#CFC5B6",
      "#B1A28D",
      "#8E806E",
      "#625647"

    ];

    const workforceColors = [

      "#EEF0E9",
      "#D5DFCD",
      "#B2C5A6",
      "#809C75",
      "#526B55"

    ];

    function recolor(layer, colors) {

      const renderer = layer.renderer.clone();

      renderer.classBreakInfos.forEach(
        (info, index) => {

          if (colors[index]) {
            info.symbol.color = colors[index];
          }

        }
      );

      layer.renderer = renderer;

    }

    recolor(population, populationColors);
    recolor(workforce, workforceColors);

  }


  // ------------------------------------------------
  // Suitability weight controls
  // ------------------------------------------------

  const weightInputs = {

    highway: $("highwayWeight"),
    market: $("marketWeight"),
    workforce: $("workforceWeight"),
    flood: $("floodWeight")

  };


  function getWeights() {

    return Object.fromEntries(

      Object.entries(weightInputs).map(

        ([key, input]) => [
          key,
          Number(input.value)
        ]

      )

    );

  }


  function displayWeights() {

    const weights = getWeights();

    const total = Suitability.totalWeight(weights);

    const colors = {

      highway: "#526B55",
      market: "#ADC2A3",
      workforce: "#B78A73",
      flood: "#D9B9A5"

    };

    const normalizedBar = $("normalizedWeights");

    normalizedBar.replaceChildren();

    Object.entries(weights).forEach(
      ([key, value]) => {

        const percentage =
          total > 0 ? value / total * 100 : 0;

        $(key + "Value").textContent =

          percentage.toFixed(1) + "%";

        const segment =
          document.createElement("span");

        segment.style.width =
          percentage + "%";

        segment.style.background =
          colors[key];

        segment.title =
          key + ": " + percentage.toFixed(1) + "%";

        normalizedBar.appendChild(segment);

      }
    );

    $("totalWeight").textContent =

      total > 0 ? "100%" : "0%";

  }


  function setControlsDisabled(disabled) {

    Object.values(weightInputs).forEach(input => {

      input.disabled = disabled;

    });

    $("scenarioSelect").disabled = disabled;
    $("updateButton").disabled = disabled;
    $("resetButton").disabled = disabled;

    $("downloadButton").disabled =
      disabled || !currentResults;

  }


  Object.values(weightInputs).forEach(input => {

    input.addEventListener("input", () => {

      $("scenarioSelect").value = "custom";

      displayWeights();

      $("statusMessage").textContent =

        "Weights changed. Apply the analysis to update results.";

    });

  });


  $("scenarioSelect").addEventListener(
    "change",
    () => {

      const scenario = $("scenarioSelect").value;

      if (!scenarios[scenario]) return;

      Object.entries(scenarios[scenario])
        .forEach(([key, value]) => {

          weightInputs[key].value = value;

        });

      displayWeights();
      updateAnalysis();

    }
  );


  $("updateButton").addEventListener(

    "click",
    () => updateAnalysis()

  );


  $("resetButton").addEventListener("click", () => {

    Object.entries(Suitability.defaultWeights)
      .forEach(([key, value]) => {

        weightInputs[key].value = value;

      });

    $("scenarioSelect").value = "default";

    displayWeights();
    updateAnalysis();

  });


  // ------------------------------------------------
  // Summary statistics
  // ------------------------------------------------

  function updateSummary(results) {

    $("candidateCount").textContent =
      results.all.length;

    $("rankedCount").textContent =
      results.ranked.length;

    $("highCount").textContent =

      results.ranked.filter(item =>

        item.attributes.suitability_class ===
        "Very High"

      ).length;

    const counties = new Set(

      results.all.map(item =>

        item.attributes.county_name

      ).filter(Boolean)

    );

    $("countyCount").textContent =
      counties.size;

  }


  // ------------------------------------------------
  // Dynamic suitability distribution chart
  // ------------------------------------------------

  function updateSuitabilityChart(results) {

    const chart = $("suitabilityChart");

    chart.replaceChildren();

    const categories = [

      "Very High",
      "High",
      "Moderate",
      "Low",
      "Very Low",
      "Unclassified"

    ];

    const total = results.all.length;

    categories.forEach(category => {

      const count = results.all.filter(item =>

        item.attributes.suitability_class === category

      ).length;

      const percentage =
        total > 0 ? count / total * 100 : 0;


      const row = document.createElement("div");

      row.className = "chart-row";


      const label = document.createElement("span");

      label.textContent = category;


      const track = document.createElement("div");

      track.className = "chart-track";


      const bar = document.createElement("div");

      bar.className = "chart-bar";

      bar.style.width = percentage + "%";

      bar.style.background =
        suitabilityColors[category];

      track.appendChild(bar);


      const countLabel =
        document.createElement("span");

      countLabel.className = "chart-count";
      countLabel.textContent = count;


      const percentageLabel =
        document.createElement("span");

      percentageLabel.className =
        "chart-percentage";

      percentageLabel.textContent =
        percentage.toFixed(1) + "%";


      row.append(

        label,
        track,
        countLabel,
        percentageLabel

      );

      chart.appendChild(row);

    });


    $("chartNote").textContent =

      results.ranked.length +
      " ranked locations · " +

      (total - results.ranked.length) +
      " unclassified";

  }


  // ------------------------------------------------
  // Highlight top ten candidates
  // ------------------------------------------------

  function highlightTopCandidates(results) {

    topCandidatesLayer.removeAll();

    const graphics = results.ranked
      .slice(0, 10)
      .map(item => new Graphic({

        geometry: item.feature.geometry,

        symbol: {

          type: "simple-marker",
          style: "circle",

          size: 17,

          color: [0, 0, 0, 0],

          outline: {

            color: "#303D35",
            width: 1.8

          }

        }

      }));

    topCandidatesLayer.addMany(graphics);

    topCandidatesLayer.visible =
      candidates.visible;

  }


  // ------------------------------------------------
  // Candidate rankings
  // ------------------------------------------------

  function addCell(row, text, className = "") {

    const cell = document.createElement("td");

    cell.textContent = text ?? "—";

    if (className) {

      cell.className = className;

    }

    row.appendChild(cell);

    return cell;

  }


  function updateRankingTable(ranked) {

    const body = $("rankingBody");

    body.replaceChildren();


    ranked.slice(0, 10).forEach(item => {

      const a = item.attributes;

      const row = document.createElement("tr");


      addCell(row, a.rank);


      const siteCell = addCell(row, "");

      const siteButton =
        document.createElement("button");

      siteButton.className = "site-link";

      siteButton.textContent = a.site_id;

      siteButton.addEventListener("click", () => {

        zoomToSite(a.OBJECTID);

      });

      siteCell.appendChild(siteButton);


      addCell(row, a.county_name);

      addCell(

        row,
        a.nearest_highway || "Unnamed road"

      );

      addCell(

        row,
        Number(a.highway_distance_miles).toFixed(2)

      );

      addCell(row, a.flood_status);


      const scoreCell = addCell(

        row,
        a.suitability_score.toFixed(2),
        "score-cell"

      );


      const scoreTrack =
        document.createElement("div");

      scoreTrack.className = "score-track";


      const scoreFill =
        document.createElement("div");

      scoreFill.className = "score-fill";

      scoreFill.style.width =
        a.suitability_score + "%";

      scoreTrack.appendChild(scoreFill);

      scoreCell.appendChild(scoreTrack);


      body.appendChild(row);

    });

  }


  async function zoomToSite(objectId) {

    try {

      const result = await candidates.queryFeatures({

        objectIds: [objectId],
        outFields: ["*"],
        returnGeometry: true

      });

      const feature = result.features[0];

      if (!feature) return;


      candidates.visible = true;
      topCandidatesLayer.visible = true;

      $("toggleSites").checked = true;


      $("mapView").scrollIntoView({

        behavior: "smooth",
        block: "center"

      });


      await view.goTo({

        target: feature.geometry,
        zoom: 13

      });


      view.openPopup({

        features: [feature],

        location: feature.geometry

      });

    } catch (error) {

      console.error(error);

    }

  }


  // ------------------------------------------------
  // Apply suitability model
  // ------------------------------------------------

  async function updateAnalysis() {

    if (!ready || analysisBusy) return;

    const weights = getWeights();

    const total = Suitability.totalWeight(weights);


    if (total <= 0) {

      $("statusMessage").textContent =

        "Assign a positive weight to at least one criterion.";

      return;

    }


    analysisBusy = true;

    setControlsDisabled(true);

    $("statusMessage").textContent =
      "Updating candidate scores…";


    try {

      const results = Suitability.rankFeatures(

        originalFeatures,
        weights

      );


      const updates = results.all.map(

        item => new Graphic({

          geometry: item.feature.geometry,

          attributes: {

            OBJECTID:
              item.attributes.OBJECTID,

            suitability_score:
              item.attributes.suitability_score,

            suitability_class:
              item.attributes.suitability_class,

            rank:
              item.attributes.rank

          }

        })

      );


      const editResults = await candidates.applyEdits({

        updateFeatures: updates

      });


      const failures =

        editResults.updateFeatureResults.filter(

          result => result.error

        );


      if (failures.length > 0) {

        throw new Error(

          failures.length +
          " candidate updates failed."

        );

      }


      // Save the applied analytical scenario

      currentResults = results;

      appliedWeights = Object.fromEntries(

        Object.entries(weights).map(

          ([key, value]) => [

            key,
            value / total * 100

          ]

        )

      );


      const selected = $("scenarioSelect");

      $("activeScenario").textContent =

        selected.options[selected.selectedIndex].text;


      // Refresh all analytical outputs

      updateSummary(results);

      updateRankingTable(results.ranked);

      updateSuitabilityChart(results);

      highlightTopCandidates(results);


      if (featureTable) {
        featureTable.refresh();
      }


      $("statusMessage").textContent =
        "Analysis updated successfully.";

    } catch (error) {

      console.error(error);

      $("statusMessage").textContent =

        "Unable to update the analysis. Check the browser console.";

    } finally {

      analysisBusy = false;

      setControlsDisabled(false);

    }

  }


  // ------------------------------------------------
  // Map layer controls
  // ------------------------------------------------

  function connectLayers() {

    const layerControls = [

      ["toggleSites", candidates],
      ["toggleRoads", highways],
      ["toggleCounties", boundaries],
      ["togglePopulation", population],
      ["toggleWorkforce", workforce]

    ];


    layerControls.forEach(([id, layer]) => {

      $(id).addEventListener("change", event => {

        const checked = event.target.checked;


        if (activeTool === "swipe") {

          closeTools();

        }


        layer.visible = checked;

        $(id).checked = checked;


        if (id === "toggleSites") {

          topCandidatesLayer.visible = checked;

        }

      });

    });

  }


  // ------------------------------------------------
  // Close spatial tools
  // ------------------------------------------------

  function closeTools() {

    if (swipe) {

      view.ui.remove(swipe);
      swipe.destroy();

      swipe = null;

    }


    if (comparisonState) {

      population.visible =
        comparisonState.population;

      workforce.visible =
        comparisonState.workforce;

      candidates.visible =
        comparisonState.candidates;

      topCandidatesLayer.visible =
        comparisonState.candidates;


      $("togglePopulation").checked =
        population.visible;

      $("toggleWorkforce").checked =
        workforce.visible;

      $("toggleSites").checked =
        candidates.visible;


      comparisonState = null;

    }


    if (measurement) {

      view.ui.remove(measurement);
      measurement.destroy();

      measurement = null;

    }


    $("attributeSection").hidden = true;

    activeTool = null;

  }


  // ------------------------------------------------
  // Widget 1: Swipe
  // Demographic comparison
  // ------------------------------------------------

  $("compareButton").addEventListener("click", () => {

    if (activeTool === "swipe") {

      closeTools();
      return;

    }


    closeTools();


    comparisonState = {

      population: population.visible,
      workforce: workforce.visible,
      candidates: candidates.visible

    };


    population.visible = true;
    workforce.visible = true;

    candidates.visible = false;
    topCandidatesLayer.visible = false;


    $("togglePopulation").checked = true;
    $("toggleWorkforce").checked = true;
    $("toggleSites").checked = false;


    swipe = new Swipe({

      view: view,

      leadingLayers: [population],
      trailingLayers: [workforce],

      position: 50,
      direction: "horizontal"

    });

    view.ui.add(swipe);

    activeTool = "swipe";


    $("statusMessage").textContent =

      "Left: population density (brown). Right: working-age density (green).";


    $("mapView").scrollIntoView({

      behavior: "smooth",
      block: "center"

    });

  });


  // ------------------------------------------------
  // Widget 2: DistanceMeasurement2D
  // Geographic distance measurement
  // ------------------------------------------------

  $("measureButton").addEventListener("click", () => {

    if (activeTool === "measurement") {

      closeTools();
      return;

    }

    closeTools();


    measurement = new DistanceMeasurement2D({

      view: view,
      unit: "miles"

    });

    view.ui.add(measurement, "top-right");

    activeTool = "measurement";


    $("statusMessage").textContent =

      "Measure straight-line geographic distances using the map tool.";


    $("mapView").scrollIntoView({

      behavior: "smooth",
      block: "center"

    });

  });


  // ------------------------------------------------
  // Widget 3: FeatureTable
  // Interactive candidate attributes
  // ------------------------------------------------

  $("tableButton").addEventListener("click", () => {

    if (activeTool === "table") {

      closeTools();
      return;

    }

    closeTools();

    $("attributeSection").hidden = false;


    if (!featureTable) {

      featureTable = new FeatureTable({

        view: view,
        layer: candidates,

        container: "featureTable",

        multiSortEnabled: true,
        editingEnabled: false,

        visibleElements: {

          menuItems: {

            clearSelection: true,
            refreshData: true,
            toggleColumns: true

          }

        }

      });

    }


    activeTool = "table";


    $("attributeSection").scrollIntoView({

      behavior: "smooth",
      block: "start"

    });

  });


  $("clearTools").addEventListener("click", () => {

    closeTools();

    $("statusMessage").textContent =
      "Spatial tools closed.";

  });


  // ------------------------------------------------
  // CSV export
  // ------------------------------------------------

  function downloadResults() {

    if (!currentResults || !appliedWeights) return;


    const fields = [

      "rank",
      "site_id",
      "county_name",

      "latitude",
      "longitude",

      "nearest_highway",
      "highway_distance_miles",

      "population_density",
      "workforce_density",
      "flood_status",

      "highway_score",
      "market_score",
      "workforce_score",
      "flood_score",

      "suitability_score",
      "suitability_class",

      "highway_weight_pct",
      "market_weight_pct",
      "workforce_weight_pct",
      "flood_weight_pct"

    ];


    function escapeCSV(value) {

      if (value === null || value === undefined) {

        return "";

      }

      let text = String(value);

      if (

        typeof value === "string" &&
        /^[=+\-@\t\r]/.test(text)

      ) {

        text = "'" + text;

      }

      return '"' +
        text.replace(/"/g, '""') +
        '"';

    }


    const unranked = currentResults.all.filter(

      item => item.attributes.rank === null

    );


    const records = [

      ...currentResults.ranked,
      ...unranked

    ];


    const lines = [

      fields.join(","),

      ...records.map(item => {

        const attributes = {

          ...item.attributes,

          highway_weight_pct:
            appliedWeights.highway,

          market_weight_pct:
            appliedWeights.market,

          workforce_weight_pct:
            appliedWeights.workforce,

          flood_weight_pct:
            appliedWeights.flood

        };

        return fields.map(

          field => escapeCSV(attributes[field])

        ).join(",");

      })

    ];


    const blob = new Blob(

      [lines.join("\r\n")],

      { type: "text/csv;charset=utf-8;" }

    );


    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;

    link.download =
      "dfw_distribution_center_suitability.csv";

    document.body.appendChild(link);

    link.click();
    link.remove();


    setTimeout(

      () => URL.revokeObjectURL(url),
      1000

    );

  }


  $("downloadButton").addEventListener(

    "click",
    downloadResults

  );


  // ------------------------------------------------
  // Methodology dialog
  // ------------------------------------------------

  $("aboutButton").addEventListener("click", () => {

    $("aboutDialog").showModal();

  });


  $("closeAbout").addEventListener("click", () => {

    $("aboutDialog").close();

  });


  // ------------------------------------------------
  // Initialize application
  // ------------------------------------------------

  async function initialize() {

    setControlsDisabled(true);

    $("tableButton").disabled = true;
    $("compareButton").disabled = true;
    $("measureButton").disabled = true;

    $("togglePopulation").disabled = true;
    $("toggleWorkforce").disabled = true;


    $("statusMessage").textContent =
      "Loading geographic datasets…";


    try {

      await view.when();

      await loadCandidates();


      // Fit the initial map to candidate locations

      const candidateExtent =
        await candidates.queryExtent();

      if (candidateExtent.extent) {

        await view.goTo(

          candidateExtent.extent.expand(1.12),

          { animate: false }

        );

      }


      connectLayers();

      displayWeights();

      ready = true;


      await updateAnalysis();


      $("tableButton").disabled = false;
      $("measureButton").disabled = false;


      // Demographic comparison is initialized separately

      try {

        await configureDemographics();

        $("compareButton").disabled = false;

        $("togglePopulation").disabled = false;
        $("toggleWorkforce").disabled = false;

      } catch (error) {

        console.error(

          "Demographic renderer error:",
          error

        );

        $("statusMessage").textContent =

          "Candidate analysis ready. Demographic comparison could not initialize.";

      }


      console.log(

        "DFW Logistics Site Selection initialized."

      );

    } catch (error) {

      console.error(error);

      $("statusMessage").textContent =

        "Application initialization failed. Check the browser console.";

    }

  }


  initialize();

});
