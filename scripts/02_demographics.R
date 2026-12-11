# ==================================================
# 02 - Demographic Data Collection
# Source: U.S. Census Bureau
# ==================================================

source("scripts/01_setup.R")

# Retrieve census tract boundaries

dfw_tracts <- tigris::tracts(
  state = "TX",
  county = unname(county_codes),
  year = data_year,
  cb = FALSE,
  class = "sf"
)

# Prepare geographic boundaries

dfw_tracts <- dfw_tracts |>
  mutate(
    county_name = unname(county_codes[COUNTYFP])
  ) |>
  st_make_valid() |>
  st_transform(web_crs)

# Validate geographic coverage

dfw_tracts |>
  st_drop_geometry() |>
  count(county_name)

# Export geographic boundaries

st_write(
  dfw_tracts,
  "data/processed/dfw_tracts.geojson",
  delete_dsn = TRUE,
  quiet = TRUE
)

# ACS 2020-2024 five-year estimates
# Table B01001: Sex by Age

# Population aged 18-64

male_age_vars <- sprintf(
  "B01001_%03d", 7:19
)

female_age_vars <- sprintf(
  "B01001_%03d", 31:43
)

age_vars <- c(
  male_age_vars,
  female_age_vars
)

acs_variables <- c(
  "B01001_001",
  age_vars
)

# Retrieve Census data

acs_data <- get_acs(
  geography = "tract",
  variables = acs_variables,
  state = "TX",
  county = unname(county_codes),
  year = data_year,
  survey = "acs5",
  output = "wide",
  geometry = FALSE
)

# Save raw data

write_csv(
  acs_data,
  "data/raw/acs_2024_demographics.csv"
)

message("Demographic data collected.")

# Identify population estimate columns

age_estimates <- paste0(age_vars, "E")

population_columns <- c(
  "B01001_001E",
  age_estimates
)

# Handle invalid Census values

demographics <- acs_data |>
  mutate(
    across(
      all_of(population_columns),
      ~ if_else(.x < 0, NA_real_, .x)
    )
  ) |>
  mutate(
    total_population = B01001_001E,
    
    working_age_population = rowSums(
      across(all_of(age_estimates)),
      na.rm = FALSE
    ),
    
    working_age_pct = if_else(
      total_population > 0,
      100 * working_age_population /
        total_population,
      NA_real_
    )
  ) |>
  select(
    GEOID,
    total_population,
    working_age_population,
    working_age_pct
  )

# Join demographic data to census tracts

dfw_demographics <- dfw_tracts |>
  left_join(
    demographics,
    by = "GEOID"
  ) |>
  mutate(
    land_area_sqmi = ALAND / 2589988.11,
    
    population_density = if_else(
      land_area_sqmi > 0,
      total_population / land_area_sqmi,
      NA_real_
    ),
    
    workforce_density = if_else(
      land_area_sqmi > 0,
      working_age_population / land_area_sqmi,
      NA_real_
    )
  )

message("Demographic indicators calculated.")

# Summary of geographic coverage

dfw_demographics |>
  st_drop_geometry() |>
  group_by(county_name) |>
  summarise(
    census_tracts = n(),
    total_population = sum(
      total_population, na.rm = TRUE
    ),
    working_age_population = sum(
      working_age_population, na.rm = TRUE
    )
  ) |>
  print()

# Missing values

dfw_demographics |>
  st_drop_geometry() |>
  summarise(
    across(
      c(
        total_population,
        working_age_population,
        population_density,
        workforce_density
      ),
      ~ sum(is.na(.x))
    )
  ) |>
  print()

# Correlation analysis

correlation <- cor(
  dfw_demographics$population_density,
  dfw_demographics$workforce_density,
  use = "complete.obs"
)

print(correlation)

st_write(
  dfw_demographics,
  "data/processed/dfw_demographics.geojson",
  delete_dsn = TRUE,
  quiet = TRUE
)

message("Demographic dataset exported successfully.")

# Interactive demographic preview

pop_palette <- colorQuantile(
  palette = "Blues",
  domain = dfw_demographics$population_density,
  n = 5,
  na.color = "#cccccc"
)

work_palette <- colorQuantile(
  palette = "Greens",
  domain = dfw_demographics$workforce_density,
  n = 5,
  na.color = "#cccccc"
)

demographic_map <- leaflet(dfw_demographics) |>  
  addTiles(
    group = "Street map"
  ) |>
  
  addProviderTiles(
    providers$Esri.WorldImagery,
    group = "Satellite imagery"
  ) |>
  
  addPolygons(
    fillColor = ~pop_palette(population_density),
    color = "#ffffff",
    weight = 0.5,
    fillOpacity = 0.8,
    group = "Population density",
    popup = ~paste0(
      "<b>County:</b> ", county_name,
      "<br><b>Population:</b> ",
      format(total_population, big.mark = ","),
      "<br><b>Population density:</b> ",
      round(population_density, 1)
    )
  ) |>
  
  addPolygons(
    fillColor = ~work_palette(workforce_density),
    color = "#ffffff",
    weight = 0.5,
    fillOpacity = 0.8,
    group = "Workforce density",
    popup = ~paste0(
      "<b>County:</b> ", county_name,
      "<br><b>Working-age population:</b> ",
      format(working_age_population, big.mark = ","),
      "<br><b>Workforce density:</b> ",
      round(workforce_density, 1)
    )
  ) |>
  
  addLegend(
    pal = pop_palette,
    values = ~population_density,
    title = "Population per sq. mile",
    position = "bottomright",
    group = "Population density"
  ) |>
  
  addLegend(
    pal = work_palette,
    values = ~workforce_density,
    title = "Working-age people per sq. mile",
    position = "bottomright",
    group = "Workforce density"
  ) |>
  
  addLayersControl(
    baseGroups = c(
      "Street map",
      "Satellite imagery"
    ),
    overlayGroups = c(
      "Population density",
      "Workforce density"
    ),
    options = layersControlOptions(
      collapsed = FALSE
    )
  ) |>
  
  hideGroup("Workforce density") |>
  
  hideGroup("Satellite imagery") |>
  
  addScaleBar(position = "bottomleft")
# Display interactive map
demographic_map

# Save interactive map as HTML
htmlwidgets::saveWidget(
  demographic_map,
  file = "output/maps/dfw_demographics.html",
  selfcontained = TRUE
)