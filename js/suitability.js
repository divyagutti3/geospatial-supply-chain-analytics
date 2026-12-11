
/* ==================================================
   Multi-criteria suitability model
   ================================================== */

const Suitability = {

  defaultWeights: {
    highway: 40,
    market: 20,
    workforce: 15,
    flood: 25
  },


  // Calculate the total weight

  totalWeight(weights) {

    return Object.values(weights)
      .reduce((sum, value) => sum + value, 0);

  },


  // Calculate a weighted suitability score

  calculateScore(attributes, weights) {

    const indicators = [
      attributes.highway_score,
      attributes.market_score,
      attributes.workforce_score,
      attributes.flood_score
    ];

    // Unknown flood classifications remain unranked

    if (
      attributes.flood_status !== "Outside SFHA" &&
      attributes.flood_status !== "Within SFHA"
    ) {

      return null;

    }

    // Do not replace missing indicators with zero

    if (indicators.some(
      value => value === null ||
               value === undefined ||
               !Number.isFinite(Number(value))
    )) {

      return null;

    }

    const total = this.totalWeight(weights);

    if (total <= 0) {
      return null;
    }

    const score = (
      weights.highway * Number(attributes.highway_score) +
      weights.market * Number(attributes.market_score) +
      weights.workforce * Number(attributes.workforce_score) +
      weights.flood * Number(attributes.flood_score)
    ) / total;

    return Math.round(score * 100) / 100;

  },


  // Classify scores using the same thresholds as R

  classify(score) {

    if (score === null || !Number.isFinite(score)) {
      return "Unclassified";
    }

    if (score >= 80) return "Very High";
    if (score >= 60) return "High";
    if (score >= 40) return "Moderate";
    if (score >= 20) return "Low";

    return "Very Low";

  },


  // Recalculate and rank candidate locations

  rankFeatures(features, weights) {

    const results = features.map(feature => {

      const attributes = feature.attributes;

      const score = this.calculateScore(
        attributes,
        weights
      );

      return {

        feature: feature,

        attributes: {
          ...attributes,
          suitability_score: score,
          suitability_class: this.classify(score),
          rank: null
        }

      };

    });

    const ranked = results
      .filter(item =>
        item.attributes.suitability_score !== null
      )
      .sort((a, b) =>

        b.attributes.suitability_score -
        a.attributes.suitability_score ||

        a.attributes.site_id.localeCompare(
          b.attributes.site_id
        )

      );

    // Preserve tied ranks, as in R's min_rank()

    ranked.forEach((item, index) => {

      if (
        index > 0 &&
        item.attributes.suitability_score ===
        ranked[index - 1].attributes.suitability_score
      ) {

        item.attributes.rank =
          ranked[index - 1].attributes.rank;

      } else {

        item.attributes.rank = index + 1;

      }

    });

    return {

      all: results,
      ranked: ranked

    };

  }

};
