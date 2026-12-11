
# DFW Distribution Center Site Selection

An interactive geospatial decision-support application for distribution center site selection using R, spatial multi-criteria analysis, and ArcGIS Maps SDK for JavaScript.

**[Launch the Interactive Application](https://divyagutti3.github.io/geospatial-supply-chain-analytics/)**

Developed by Divya Gutti | December 2026

---

## Project Overview

Distribution center location decisions involve balancing transportation accessibility, market demand, workforce availability, and environmental constraints.

This project explores how these factors influence geographic suitability across four North Texas counties: Collin, Dallas, Denton, and Tarrant.

The project combines spatial data processing and analysis in R with an interactive HTML5 web GIS application developed using the ArcGIS Maps SDK for JavaScript.

Rather than identifying a single optimal location, the application allows users to explore how different planning priorities influence the suitability and ranking of potential distribution center locations.

## Objectives

- Collect and integrate demographic, transportation, and environmental datasets.
- Generate hypothetical candidate locations through systematic spatial sampling.
- Develop a weighted multi-criteria spatial suitability model.
- Examine how alternative decision-making priorities influence candidate rankings.
- Communicate spatial and analytical findings through an interactive web GIS application.

## Study Area

The study area consists of four counties within the Dallas–Fort Worth region of North Texas.

| County | State |
|---|---|
| Collin | Texas |
| Dallas | Texas |
| Denton | Texas |
| Tarrant | Texas |

A systematic grid with five-kilometer spacing was used to generate 368 hypothetical candidate locations across the study area.

## Application Features

### Interactive Mapping

- Candidate suitability visualization
- Primary highway network
- Census tract boundaries
- Population density layer
- Working-age population density layer
- Interactive candidate pop-ups
- Top ten candidate highlighting

### Analytical Functionality

- Adjustable suitability criterion weights
- Automatic weight normalization
- Predefined planning scenarios
- Dynamic suitability score calculation
- Dynamic candidate classification and ranking
- Suitability distribution chart
- Summary statistics
- CSV export of candidate-level analytical results

### Spatial Exploration

- Comparative demographic visualization
- Geographic distance measurement
- Interactive candidate attribute table
- Navigation from ranked candidates to their geographic locations

## Technology Stack

| Technology | Purpose |
|---|---|
| R | Data acquisition, processing, and analysis |
| sf | Spatial data manipulation and geographic operations |
| tidycensus | American Community Survey data acquisition |
| tigris | Geographic boundaries and transportation data |
| HTML5 | Web application structure |
| CSS | Interface design and responsive layout |
| JavaScript | Interactive analytical functionality |
| ArcGIS Maps SDK for JavaScript 4.34 | Web mapping and spatial exploration |
| Git | Version control |
| GitHub Pages | Web application deployment |

## Data Sources

| Dataset | Source | Reference Period | Analytical Purpose |
|---|---|---|---|
| Population estimates | American Community Survey | 2020–2024 | Market potential |
| Working-age population | American Community Survey | 2020–2024 | Workforce availability |
| Census tract boundaries | TIGER/Line | 2024 | Geographic framework |
| Primary road network | TIGER/Line | 2024 | Transportation accessibility |
| Flood hazard classifications | FEMA National Flood Hazard Layer | Retrieved in 2026 | Environmental screening |

The analytical datasets were collected, processed, and integrated through R scripts.

## Methodology

### 1. Geographic Data Preparation

Census tract boundaries were collected for Collin, Dallas, Denton, and Tarrant counties.

Demographic estimates from the American Community Survey were integrated with the geographic boundaries.

Population density and working-age population density were calculated using census tract land area.

### 2. Candidate Location Generation

A systematic spatial grid was generated at five-kilometer intervals using a projected coordinate reference system.

Candidate points located outside the study area were removed.

The resulting dataset contains 368 hypothetical candidate locations.

These points serve as consistent geographic screening units rather than verified commercial or industrial properties.

### 3. Transportation Accessibility

Straight-line distance from each candidate location to its nearest primary highway segment was calculated.

Shorter highway distances were assigned higher transportation accessibility scores.

The analysis measures geographic proximity rather than actual road-network travel distance or travel time.

### 4. Demographic Characteristics

Two demographic indicators were incorporated into the suitability model:

- Population density as a proxy for potential market demand.
- Working-age population density as a proxy for potential workforce availability.

The two indicators exhibited a strong positive correlation of approximately 0.967 across candidate locations.

Their combined default weighting was limited to reduce the influence of overlapping demographic characteristics.

### 5. Flood Hazard Screening

Candidate coordinates were queried against FEMA's National Flood Hazard Layer to determine whether each location was situated within a designated Special Flood Hazard Area (SFHA).

Candidate locations were categorized as:

- Outside SFHA
- Within SFHA
- Unknown

Locations outside SFHAs received a flood suitability score of 100, while locations within SFHAs received a score of 0.

Locations with unknown flood classifications were retained in the dataset but excluded from suitability rankings.

### 6. Indicator Standardization

Continuous indicators were standardized to a common scale ranging from 0 to 100 using min-max normalization.

For indicators where higher values indicate greater suitability:

    Standardized Score = 100 × (x − minimum) / (maximum − minimum)

Highway distance was reverse scored because shorter distances indicate greater suitability:

    Highway Score = 100 × (maximum − x) / (maximum − minimum)

Standardization allows indicators measured in different units to be incorporated into a common analytical framework.

### 7. Weighted Suitability Model

The final suitability score is calculated using a weighted linear combination of four standardized indicators.

    S = (wH × H + wM × M + wW × W + wF × F)
        / (wH + wM + wW + wF)

Where:

- S = Overall suitability score
- H = Highway proximity score
- M = Market potential score
- W = Workforce availability score
- F = Flood hazard suitability score
- w = Relative weight assigned to each criterion

The default model uses the following weights:

| Criterion | Default Weight |
|---|---:|
| Highway proximity | 40% |
| Market potential | 20% |
| Workforce availability | 15% |
| Flood hazard screening | 25% |
| **Total** | **100%** |

These weights represent judgment-based planning assumptions rather than empirically optimized industry standards.

Users can modify the relative importance of each criterion through the interactive application.

### 8. Suitability Classification

Candidate scores are assigned to fixed suitability intervals.

| Classification | Score Range |
|---|---|
| Very High | 80–100 |
| High | 60 to less than 80 |
| Moderate | 40 to less than 60 |
| Low | 20 to less than 40 |
| Very Low | 0 to less than 20 |
| Unclassified | Insufficient information |

Fixed classification intervals allow results to be compared across alternative weighting scenarios.

## Scenario Analysis

The application includes six predefined analytical scenarios.

| Scenario | Highway | Market | Workforce | Flood |
|---|---:|---:|---:|---:|
| Default | 40% | 20% | 15% | 25% |
| Balanced | 25% | 25% | 25% | 25% |
| Transportation-focused | 60% | 15% | 10% | 15% |
| Market-focused | 25% | 50% | 10% | 15% |
| Workforce-focused | 25% | 15% | 45% | 15% |
| Flood-conscious | 25% | 15% | 10% | 50% |

Users can also define custom weighting scenarios.

Relative weights are automatically normalized during analysis, allowing users to explore different planning priorities without manually ensuring that weights sum to 100%.

The suitability map, rankings, summary statistics, and distribution chart are updated dynamically.

## Analytical Results

### Candidate Locations

| Metric | Count |
|---|---:|
| Total candidate locations | 368 |
| Ranked candidate locations | 360 |
| Unclassified candidate locations | 8 |
| Counties represented | 4 |

### Flood Hazard Screening

| Classification | Locations | Percentage |
|---|---:|---:|
| Outside SFHA | 292 | 79.35% |
| Within SFHA | 68 | 18.48% |
| Unknown | 8 | 2.17% |
| **Total** | **368** | **100%** |

### Default Suitability Distribution

| Classification | Locations | Percentage |
|---|---:|---:|
| Very High | 25 | 6.79% |
| High | 167 | 45.38% |
| Moderate | 98 | 26.63% |
| Low | 62 | 16.85% |
| Very Low | 8 | 2.17% |
| Unclassified | 8 | 2.17% |
| **Total** | **368** | **100%** |

Percentages may not sum to exactly 100% due to rounding.

Under the default weighting scenario, 192 candidate locations received high or very high suitability scores, representing approximately 52.2% of all candidate locations.

These findings represent relative suitability under the selected analytical framework, rather than definitive recommendations for facility development.

The interactive application allows users to investigate how the spatial distribution of suitability and the highest-ranked candidates change under alternative planning assumptions.

## ArcGIS Widgets

Three ArcGIS widgets are incorporated into the application to support spatial exploration and interactive analysis.

| Widget | Purpose |
|---|---|
| Swipe | Side-by-side comparison of population density and working-age population density |
| DistanceMeasurement2D | Measurement of geographic distances between selected map locations |
| FeatureTable | Interactive exploration and sorting of candidate-level attributes |

Additional map controls include the Home and ScaleBar widgets.

## Repository Structure

    geospatial-supply-chain-analytics/
    |
    |-- data/
    |   |-- raw/
    |   |-- processed/
    |
    |-- scripts/
    |   |-- R data preparation scripts
    |   |-- R spatial analysis scripts
    |   |-- R suitability modeling scripts
    |
    |-- output/
    |-- docs/
    |
    |-- css/
    |   |-- style.css
    |
    |-- js/
    |   |-- app.js
    |   |-- suitability.js
    |
    |-- index.html
    |-- README.md

## Processed Geographic Datasets

| File | Description |
|---|---|
| candidate_suitability.geojson | Candidate locations, standardized indicators, suitability scores, and rankings |
| dfw_demographics.geojson | Census tract demographic characteristics |
| dfw_primary_roads.geojson | Primary transportation network |
| dfw_tracts.geojson | Census tract geographic boundaries |

The web application uses the processed geographic datasets directly, allowing the published application to operate without rerunning the R analysis.

## Running the Application Locally

Clone the repository:

    git clone https://github.com/divyagutti3/geospatial-supply-chain-analytics.git

Open the project in RStudio and install the servr package if necessary:

    install.packages("servr")

Start a local web server from the project directory:

    servr::httd(
      dir = ".",
      browser = TRUE,
      daemon = TRUE
    )

An internet connection is required to access the ArcGIS Maps SDK and online basemap services.

Alternatively, access the published application directly:

https://divyagutti3.github.io/geospatial-supply-chain-analytics/

## Limitations

- Candidate locations represent hypothetical screening points rather than verified industrial properties.
- The five-kilometer sampling interval may omit suitable locations between candidate points.
- Highway proximity measures straight-line distance rather than actual truck travel times or road-network accessibility.
- Population density serves as a proxy for potential market demand rather than observed customer demand.
- Working-age population density does not directly measure labor force participation, occupational skills, or workforce availability.
- The demographic indicators are strongly correlated.
- Flood classifications are evaluated at individual candidate coordinates rather than across potential facility footprints.
- Locations outside Special Flood Hazard Areas are not necessarily free from flood risk.
- Industrial zoning, parcel availability, land acquisition costs, utility infrastructure, and construction feasibility are not included.
- Suitability rankings depend on the selected indicators and weighting assumptions.

The application is intended for preliminary geographic screening rather than final facility location or investment decisions.

## Future Development

Potential extensions of this project include:

- Road-network-based accessibility analysis
- Freight travel-time and congestion modeling
- Industrial zoning and land-use integration
- Parcel-level suitability assessment
- Warehouse and distribution network integration
- Facility location optimization
- Transportation and operating cost analysis
- Additional environmental and infrastructure constraints

These extensions would support a more comprehensive assessment of distribution center location decisions.

## References

### Data Sources

- [U.S. Census Bureau: American Community Survey](https://www.census.gov/programs-surveys/acs)
- [U.S. Census Bureau: TIGER/Line Shapefiles](https://www.census.gov/geographies/mapping-files/time-series/geo/tiger-line-file.html)
- [Federal Emergency Management Agency: National Flood Hazard Layer](https://www.fema.gov/flood-maps/national-flood-hazard-layer)
- [FEMA Flood Map Service Center](https://msc.fema.gov/)

### Spatial Analysis and Data Processing

- [sf: Simple Features for R](https://r-spatial.github.io/sf/)
- [tidycensus: Access U.S. Census Data in R](https://walker-data.com/tidycensus/)
- [tigris: Load Census Geographic Data](https://github.com/walkerke/tigris)
- [R Project for Statistical Computing](https://www.r-project.org/)

### Application Development

- [ArcGIS Maps SDK for JavaScript](https://developers.arcgis.com/javascript/)
- [ArcGIS FeatureLayer Documentation](https://developers.arcgis.com/javascript/latest/references/core/layers/FeatureLayer/)
- [ArcGIS GeoJSONLayer Documentation](https://developers.arcgis.com/javascript/latest/references/core/layers/GeoJSONLayer/)
- [ArcGIS Swipe Widget](https://developers.arcgis.com/javascript/latest/references/core/widgets/Swipe/)
- [ArcGIS DistanceMeasurement2D Widget](https://developers.arcgis.com/javascript/latest/references/core/widgets/DistanceMeasurement2D/)
- [ArcGIS FeatureTable Widget](https://developers.arcgis.com/javascript/latest/references/core/widgets/FeatureTable/)
- [GitHub Pages Documentation](https://docs.github.com/en/pages)

## Author

**Divya Gutti**

M.S. Social Data Analytics and Research  
The University of Texas at Dallas

Academic and professional interests include geographic information systems, spatial analytics, supply chain management, and data-driven decision-making.

---

Developed as a graduate GIS course project at The University of Texas at Dallas.

December 2026
