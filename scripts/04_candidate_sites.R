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