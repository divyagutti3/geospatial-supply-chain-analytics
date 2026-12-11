
/* ==================================================
   DFW Logistics Site Selection
   ArcGIS Maps SDK for JavaScript 4.34
   ================================================== */

require([

  "esri/Map",
  "esri/views/MapView",
  "esri/layers/GeoJSONLayer",
  "esri/layers/FeatureLayer",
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
  // Suitability symbology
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
    title: "Study area census tracts",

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
    opacity: 0.75,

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
            label: "Population"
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
    opacity: 0.75,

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


  // ------------------------------------------------
  // Map initialization
  // ------------------------------------------------

  const map = new Map({

    basemap: "gray-vector",

    layers: [
      population,
      workforce,
      boundaries,
      highways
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


  // Add standard navigation tools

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
  // Candidate popup configuration
  // ------------------------------------------------

  const candidatePopup = {

    title: "Candidate {site_id}",

    content: [{

      type: "fields",

      fieldInfos: [

        { fieldName: "rank", label: "Rank" },

        { fieldName: "county_name", label: "County" },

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
          label: "People per sq. mile",
          format: { places: 1, digitSeparator: true }
        },

        {
          fieldName: "workforce_density",
          label: "Working-age people per sq. mile",
          format: { places: 1, digitSeparator: true }
        },

        {
          fieldName: "flood_status",
          label: "Flood classification"
        }

      ]

    }]

  };


  // ------------------------------------------------
  // Application state
  // ------------------------------------------------

  let candidates;
  let originalFeatures = [];

  let swipe = null;
  let measurement = null;
  let featureTable = null;

  let activeTool = null;
  let comparisonState = null;


  // ------------------------------------------------
  // Load original candidate dataset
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


    // Explicit field definitions prevent ambiguity
    // when the original dataset contains null values.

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


    // Client-side FeatureLayer supports dynamic edits
    // and the ArcGIS FeatureTable widget.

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

    await candidates.load();

  }


  // ------------------------------------------------
  // Demographic map renderers
  // ------------------------------------------------

  async function configureDemographics() {

    await Promise.all([
      population.load(),
      workforce.load()
    ]);

    const populationResult =
      await colorRendererCreator.createClassBreaksRenderer({

        layer: population,
        view: view,

        field: "population_density",

        classificationMethod: "quantile",
        numClasses: 5,
        theme: "high-to-low"

      });

    population.renderer = populationResult.renderer;


    const workforceResult =
      await colorRendererCreator.createClassBreaksRenderer({

        layer: workforce,
        view: view,

        field: "workforce_density",

        classificationMethod: "quantile",
        numClasses: 5,
        theme: "high-to-low"

      });

    workforce.renderer = workforceResult.renderer;

  }


  // ------------------------------------------------
  // Read and display suitability weights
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
        ([key, input]) => [key, Number(input.value)]
      )

    );

  }

  function displayWeights() {

    const weights = getWeights();
    const total = Suitability.totalWeight(weights);

    Object.entries(weights).forEach(([key, value]) => {

      $(key + "Value").textContent = value + "%";

    });

    $("totalWeight").textContent = total + "%";

    $("totalWeight").style.color =
      total === 100 ? "#526B55" : "#9A6048";

  }

  Object.values(weightInputs).forEach(input => {

    input.addEventListener("input", displayWeights);

  });


  // ------------------------------------------------
  // Update summary statistics
  // ------------------------------------------------

  function updateSummary(results) {

    $("candidateCount").textContent =
      results.all.length;

    $("rankedCount").textContent =
      results.ranked.length;

    $("highCount").textContent =
      results.ranked.filter(item =>

        item.attributes.suitability_class === "Very High"

      ).length;

    const counties = new Set(

      results.all.map(
        item => item.attributes.county_name
      ).filter(Boolean)

    );

    $("countyCount").textContent = counties.size;

  }


  // ------------------------------------------------
  // Candidate ranking table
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

      const siteButton = document.createElement("button");

      siteButton.className = "site-link";
      siteButton.textContent = a.site_id;

      siteButton.addEventListener("click", async () => {

        await zoomToSite(a.OBJECTID);

      });

      siteCell.appendChild(siteButton);

      addCell(row, a.county_name);

      addCell(row, a.nearest_highway || "Unnamed road");

      addCell(
        row,
        Number(a.highway_distance_miles).toFixed(2)
      );

      addCell(row, a.flood_status);

      addCell(
        row,
        a.suitability_score.toFixed(2),
        "score-cell"
      );

      body.appendChild(row);

    });

  }


  async function zoomToSite(objectId) {

    const result = await candidates.queryFeatures({

      objectIds: [objectId],
      outFields: ["*"],
      returnGeometry: true

    });

    const feature = result.features[0];

    if (!feature) return;

    candidates.visible = true;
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

  }


  // ------------------------------------------------
  // Dynamic suitability calculation
  // ------------------------------------------------

  async function updateAnalysis() {

    const weights = getWeights();
    const total = Suitability.totalWeight(weights);

    if (total <= 0) {

      $("statusMessage").textContent =
        "Please assign a positive weight to at least one criterion.";

      return;

    }

    $("updateButton").disabled = true;

    $("statusMessage").textContent =
      "Updating candidate scores…";

    try {

      const results = Suitability.rankFeatures(
        originalFeatures,
        weights
      );

      const updates = results.all.map(item =>

        new Graphic({

          geometry: item.feature.geometry,

          attributes: {

            OBJECTID: item.attributes.OBJECTID,

            suitability_score:
              item.attributes.suitability_score,

            suitability_class:
              item.attributes.suitability_class,

            rank: item.attributes.rank

          }

        })

      );

      const editResults = await candidates.applyEdits({

        updateFeatures: updates

      });

      const failed = editResults.updateFeatureResults
        .filter(result => result.error);

      if (failed.length > 0) {

        throw new Error(
          failed.length + " candidate updates failed."
        );

      }

      updateSummary(results);
      updateRankingTable(results.ranked);

      if (featureTable) {
        featureTable.refresh();
      }

      $("statusMessage").textContent =

        total === 100

          ? "Analysis updated."

          : "Analysis updated using normalized weights.";

    } catch (error) {

      console.error(error);

      $("statusMessage").textContent =
        "Unable to update the analysis. Check the browser console.";

    } finally {

      $("updateButton").disabled = false;

    }

  }


  $("updateButton").addEventListener(
    "click",
    updateAnalysis
  );

  $("resetButton").addEventListener("click", () => {

    Object.entries(
      Suitability.defaultWeights
    ).forEach(([key, value]) => {

      weightInputs[key].value = value;

    });

    displayWeights();

    updateAnalysis();

  });


  // ------------------------------------------------
  // Layer visibility controls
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

        if (activeTool === "swipe") {
          closeTools();
        }

        layer.visible = event.target.checked;

        $(id).checked = layer.visible;

      });

    });

  }


  // ------------------------------------------------
  // Close or reset active spatial tools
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

      $("togglePopulation").checked =
        population.visible;

      $("toggleWorkforce").checked =
        workforce.visible;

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
  // Compare two demographic indicators
  // ------------------------------------------------

  $("compareButton").addEventListener("click", () => {

    if (activeTool === "swipe") {

      closeTools();
      return;

    }

    closeTools();

    comparisonState = {

      population: population.visible,
      workforce: workforce.visible

    };

    population.visible = true;
    workforce.visible = true;

    $("togglePopulation").checked = true;
    $("toggleWorkforce").checked = true;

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
      "Compare population density on the left with working-age density on the right.";

  });


  // ------------------------------------------------
  // Widget 2: DistanceMeasurement2D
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

    view.ui.add(
      measurement,
      "top-right"
    );

    activeTool = "measurement";

    $("statusMessage").textContent =
      "Use the measurement tool to explore geographic distances.";

  });


  // ------------------------------------------------
  // Widget 3: FeatureTable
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

    $("updateButton").disabled = true;
    $("resetButton").disabled = true;
    $("tableButton").disabled = true;
    $("compareButton").disabled = true;

    $("statusMessage").textContent =
      "Loading geographic datasets…";

    try {

      await view.when();

      await loadCandidates();

      connectLayers();

      await updateAnalysis();

      $("resetButton").disabled = false;
      $("tableButton").disabled = false;

      // Initialize demographic comparison separately,
      // so a renderer error does not disable the core app.

      try {

        await configureDemographics();

        $("compareButton").disabled = false;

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
