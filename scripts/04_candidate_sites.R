# ==================================================
# 04 - Candidate Distribution Center Locations
# ==================================================

source("scripts/01_setup.R")

# Import demographics

dfw_demographics <- st_read(
  "data/processed/dfw_demographics.geojson",
  quiet = TRUE
) |>
  st_transform(analysis_crs)

# Import transportation network

dfw_roads <- st_read(
  "data/processed/dfw_primary_roads.geojson",
  quiet = TRUE
) |>
  st_transform(analysis_crs)

# Study area

study_area <- dfw_demographics |>
  st_union()

# Generate candidate points at 5 km intervals

candidate_grid <- st_make_grid(
  study_area,
  cellsize = 5000,
  what = "centers"
)

candidate_sites <- st_sf(
  geometry = candidate_grid
)

# Retain points within the study area

candidate_sites <- candidate_sites |>
  st_filter(
    study_area,
    .predicate = st_within
  ) |>
  mutate(
    site_id = sprintf("S%03d", row_number())
  )

print(
  paste("Candidate locations:", nrow(candidate_sites))
)

candidate_sites <- candidate_sites |>
  st_join(
    dfw_demographics |>
      select(
        GEOID,
        county_name,
        population_density,
        workforce_density
      ),
    join = st_within
  )

# Check for duplicate locations

stopifnot(
  !anyDuplicated(candidate_sites$site_id)
)

# Check missing values

candidate_sites |>
  st_drop_geometry() |>
  summarise(
    across(
      c(
        county_name,
        population_density,
        workforce_density
      ),
      ~ sum(is.na(.x))
    )
  ) |>
  print()

# Identify nearest highway segment

nearest_road <- st_nearest_feature(
  candidate_sites,
  dfw_roads
)

# Calculate distance in miles

candidate_sites$highway_distance_miles <- 
  as.numeric(
    st_distance(
      candidate_sites,
      dfw_roads[nearest_road, ],
      by_element = TRUE
    )
  ) / 1609.344

# Record nearest highway name

candidate_sites$nearest_highway <- 
  dfw_roads$FULLNAME[nearest_road]

# Inspect results

candidate_sites |>
  st_drop_geometry() |>
  select(
    site_id,
    county_name,
    nearest_highway,
    highway_distance_miles,
    population_density,
    workforce_density
  ) |>
  head(10) |>
  print()

# Convert coordinates for the web application

candidate_sites_web <- candidate_sites |>
  st_transform(web_crs)

coordinates <- st_coordinates(
  candidate_sites_web
)

candidate_sites_web$longitude <- coordinates[, 1]
candidate_sites_web$latitude <- coordinates[, 2]

# Export spatial data

st_write(
  candidate_sites_web,
  "data/processed/candidate_sites.geojson",
  delete_dsn = TRUE,
  quiet = TRUE
)

# Export attribute table

candidate_sites_web |>
  st_drop_geometry() |>
  write_csv(
    "output/tables/candidate_sites.csv"
  )

message("Candidate locations exported successfully.")

# Highway accessibility palette

access_palette <- colorNumeric(
  palette = "YlOrRd",
  domain = candidate_sites_web$highway_distance_miles
)

candidate_map <- leaflet() |>
  
  addTiles(group = "Street map") |>
  
  addPolygons(
    data = st_transform(dfw_demographics, web_crs),
    color = "#94a3b8",
    weight = 0.4,
    fillOpacity = 0.05,
    group = "Census tracts"
  ) |>
  
  addPolylines(
    data = st_transform(dfw_roads, web_crs),
    color = "#64748b",
    weight = 2,
    opacity = 0.7,
    group = "Highways"
  ) |>
  
  addCircleMarkers(
    data = candidate_sites_web,
    radius = 5,
    fillColor = ~access_palette(
      highway_distance_miles
    ),
    color = "#334155",
    weight = 1,
    fillOpacity = 0.9,
    group = "Candidate locations",
    popup = ~paste0(
      "<b>Candidate:</b> ", site_id,
      "<br><b>County:</b> ", county_name,
      "<br><b>Nearest highway:</b> ", nearest_highway,
      "<br><b>Distance:</b> ",
      round(highway_distance_miles, 2), " miles",
      "<br><b>Population density:</b> ",
      round(population_density),
      "<br><b>Workforce density:</b> ",
      round(workforce_density)
    )
  ) |>
  
  addLegend(
    pal = access_palette,
    values = candidate_sites_web$highway_distance_miles,
    title = "Distance to highway (mi)",
    position = "bottomright"
  ) |>
  
  addLayersControl(
    overlayGroups = c(
      "Census tracts",
      "Highways",
      "Candidate locations"
    ),
    options = layersControlOptions(
      collapsed = FALSE
    )
  ) |>
  
  addScaleBar(position = "bottomleft") |>
  
  setView(
    lng = -96.97,
    lat = 32.95,
    zoom = 9
  )

candidate_map

# Save interactive map

htmlwidgets::saveWidget(
  candidate_map,
  "output/maps/dfw_candidate_sites.html",
  selfcontained = TRUE
)