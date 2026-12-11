# ==================================================
# 06 - Multi-Criteria Suitability Analysis
# ==================================================

source("scripts/01_setup.R")

candidate_sites <- st_read(
  "data/processed/candidate_sites_flood.geojson",
  quiet = TRUE
)

# Validate input data

stopifnot(
  !anyDuplicated(candidate_sites$site_id)
)

candidate_sites |>
  st_drop_geometry() |>
  summarise(
    across(
      c(
        highway_distance_miles,
        population_density,
        workforce_density,
        flood_status
      ),
      ~ sum(is.na(.x))
    )
  ) |>
  print()
# Min-max normalization function

normalize <- function(x, reverse = FALSE) {
  
  if (all(is.na(x))) {
    return(rep(NA_real_, length(x)))
  }
  
  minimum <- min(x, na.rm = TRUE)
  maximum <- max(x, na.rm = TRUE)
  
  if (maximum == minimum) {
    return(ifelse(is.na(x), NA_real_, 50))
  }
  
  score <- 100 * (
    (x - minimum) / (maximum - minimum)
  )
  
  if (reverse) {
    score <- 100 - score
  }
  
  return(score)
}

# Standardize suitability indicators

candidate_sites <- candidate_sites |>
  mutate(
    highway_score = normalize(
      highway_distance_miles,
      reverse = TRUE
    ),
    
    market_score = normalize(
      population_density
    ),
    
    workforce_score = normalize(
      workforce_density
    ),
    
    flood_score = case_when(
      flood_status == "Outside SFHA" ~ 100,
      flood_status == "Within SFHA" ~ 0,
      TRUE ~ NA_real_
    )
  )
# Default criterion weights

weights <- c(
  highway = 0.40,
  market = 0.20,
  workforce = 0.15,
  flood = 0.25
)

stopifnot(
  abs(sum(weights) - 1) < 1e-8
)

# Calculate weighted suitability score

candidate_sites <- candidate_sites |>
  mutate(
    suitability_score =
      weights["highway"] * highway_score +
      weights["market"] * market_score +
      weights["workforce"] * workforce_score +
      weights["flood"] * flood_score,
    
    suitability_score = round(
      suitability_score, 2
    ),
    
    rank = min_rank(
      desc(suitability_score)
    )
  )
candidate_sites <- candidate_sites |>
  mutate(
    suitability_class = case_when(
      is.na(suitability_score) ~ "Unclassified",
      suitability_score >= 80 ~ "Very High",
      suitability_score >= 60 ~ "High",
      suitability_score >= 40 ~ "Moderate",
      suitability_score >= 20 ~ "Low",
      TRUE ~ "Very Low"
    )
  )

# Summarize results

print(
  table(candidate_sites$suitability_class)
)

summary(candidate_sites$suitability_score)
top_sites <- candidate_sites |>
  st_drop_geometry() |>
  filter(!is.na(rank)) |>
  arrange(rank, site_id) |>
  select(
    rank,
    site_id,
    county_name,
    nearest_highway,
    highway_distance_miles,
    flood_status,
    highway_score,
    market_score,
    workforce_score,
    flood_score,
    suitability_score
  ) |>
  slice_head(n = 10)

print(as_tibble(top_sites), width = Inf)
View(top_sites)

write_csv(
  top_sites,
  "output/tables/top_10_candidate_sites.csv"
)
st_write(
  st_transform(candidate_sites, web_crs),
  "data/processed/candidate_suitability.geojson",
  delete_dsn = TRUE,
  quiet = TRUE
)

candidate_sites |>
  st_drop_geometry() |>
  arrange(rank) |>
  write_csv(
    "output/tables/candidate_suitability.csv"
  )

message("Suitability analysis complete.")


suitability_palette <- colorBin(
  palette = c(
    "#b91c1c",
    "#f97316",
    "#eab308",
    "#84cc16",
    "#15803d"
  ),
  domain = c(0, 100),
  bins = c(0, 20, 40, 60, 80, 100),
  right = FALSE,
  na.color = "#94a3b8"
)

dfw_roads <- st_read(
  "data/processed/dfw_primary_roads.geojson",
  quiet = TRUE
)

dfw_tracts <- st_read(
  "data/processed/dfw_tracts.geojson",
  quiet = TRUE
)

county_boundaries <- dfw_tracts |>
  group_by(county_name) |>
  summarise()

suitability_map <- leaflet() |>
  
  addTiles(group = "Street map") |>
  
  addProviderTiles(
    providers$Esri.WorldImagery,
    group = "Satellite imagery"
  ) |>
  
  addPolygons(
    data = county_boundaries,
    fill = FALSE,
    color = "#475569",
    weight = 2,
    group = "County boundaries"
  ) |>
  
  addPolylines(
    data = dfw_roads,
    color = "#64748b",
    weight = 2,
    opacity = 0.6,
    group = "Highways"
  ) |>
  
  addCircleMarkers(
    data = candidate_sites,
    radius = 6,
    fillColor = ~suitability_palette(
      suitability_score
    ),
    color = "#ffffff",
    weight = 1,
    fillOpacity = 0.95,
    group = "Candidate suitability",
    
    popup = ~paste0(
      "<h3>Candidate ", site_id, "</h3>",
      "<b>County:</b> ", county_name,
      "<br><b>Rank:</b> ", rank,
      "<br><b>Suitability score:</b> ",
      suitability_score,
      "<br><b>Classification:</b> ",
      suitability_class,
      "<hr>",
      "<b>Nearest highway:</b> ",
      nearest_highway,
      "<br><b>Highway distance:</b> ",
      round(highway_distance_miles, 2),
      " miles",
      "<br><b>Flood status:</b> ",
      flood_status
    )
  ) |>
  
  addCircleMarkers(
    data = candidate_sites |>
      filter(!is.na(rank)) |>
      arrange(rank, site_id) |>
      slice_head(n = 10),
    radius = 10,
    color = "#1e3a8a",
    weight = 3,
    fill = FALSE,
    group = "Top 10 candidates",
    label = ~paste("Rank", rank, "-", site_id)
  ) |>
  
  addLegend(
    pal = suitability_palette,
    values = candidate_sites$suitability_score,
    title = "Suitability score",
    position = "bottomright"
  ) |>
  
  addLayersControl(
    baseGroups = c(
      "Street map",
      "Satellite imagery"
    ),
    overlayGroups = c(
      "County boundaries",
      "Highways",
      "Candidate suitability",
      "Top 10 candidates"
    ),
    options = layersControlOptions(
      collapsed = FALSE
    )
  ) |>
  
  hideGroup("Satellite imagery") |>
  
  addScaleBar(position = "bottomleft") |>
  
  setView(
    lng = -96.97,
    lat = 32.95,
    zoom = 9
  )

suitability_map

htmlwidgets::saveWidget(
  suitability_map,
  "output/maps/dfw_suitability.html",
  selfcontained = TRUE
)