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

print(top_sites, width = Inf)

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