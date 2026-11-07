"""Create auditable Parquet analytics from preserved daily observation archives.

The Spark output is derived data. It never changes source archives or the live
SQLite store, and it does not replace the matched research index calculation.
"""

from __future__ import annotations

import argparse
from pathlib import Path

from app.archive import load_archive
from app.config import HORIZONS, ROUTES
from app.domestic import airport_map


def build_analytics(archive_dir: Path, output_dir: Path) -> None:
    paths = sorted(archive_dir.glob("????-??-??.jsonl.gz"))
    if not paths:
        raise ValueError(f"No dated archives found in {archive_dir}")
    if output_dir.exists():
        raise ValueError(f"Output already exists: {output_dir}. Choose a new directory to preserve earlier results")

    # Validate canonical records and archive identity before Spark parses them.
    for path in paths:
        load_archive(path)

    try:
        from pyspark.sql import SparkSession, functions as F, types as T
    except ImportError as exc:
        raise RuntimeError('Install the analytics extra: pip install -e ".[analytics]"') from exc

    schema = T.StructType([
        T.StructField("source_id", T.StringType()),
        T.StructField("parser_version", T.StringType()),
        T.StructField("observed_at", T.StringType()),
        T.StructField("origin", T.StringType()),
        T.StructField("destination", T.StringType()),
        T.StructField("departure_date", T.StringType()),
        T.StructField("horizon_days", T.IntegerType()),
        T.StructField("airline", T.StringType()),
        T.StructField("flight_number", T.StringType()),
        T.StructField("cabin", T.StringType()),
        T.StructField("fare_family", T.StringType()),
        T.StructField("currency", T.StringType()),
        T.StructField("total_fare", T.DecimalType(14, 2)),
        T.StructField("status", T.StringType()),
        T.StructField("is_demo", T.BooleanType()),
    ])
    spark = (SparkSession.builder.master("local[*]")
             .appName("airfare-archive-analytics")
             .config("spark.sql.session.timeZone", "Asia/Kolkata")
             .getOrCreate())
    try:
        raw = spark.read.schema(schema).json([str(path.resolve()) for path in paths])
        records = (raw
            .withColumn("observed_date", F.to_date(F.to_timestamp("observed_at")))
            .withColumn("route", F.concat_ws("-", "origin", "destination"))
            .withColumn("departure_day", F.to_date("departure_date"))
            .drop("departure_date")
            .withColumnRenamed("departure_day", "departure_date"))
        # The canonical archive was checked above. These checks also catch a
        # Spark schema/coercion mismatch instead of silently dropping rows.
        known_airports = sorted(set(airport_map()) | {r[key] for r in ROUTES for key in ("origin", "destination")})
        bad = records.filter(
            F.col("observed_date").isNull()
            | F.col("departure_date").isNull()
            | (F.datediff("departure_date", "observed_date") != F.col("horizon_days"))
            | (~F.col("origin").isin(known_airports))
            | (~F.col("destination").isin(known_airports))
            | (F.col("origin") == F.col("destination"))
            | (~F.col("horizon_days").isin(*HORIZONS))
            | (F.col("currency") != "INR")
            | (F.col("is_demo") != F.lit(False))
            | ((F.col("status") == "LIVE") & (F.col("total_fare").isNull() | (F.col("total_fare") <= 0)))
            | ((F.col("status") != "LIVE") & F.col("total_fare").isNotNull())
        )
        if bad.limit(1).count():
            raise ValueError("Spark rejected a canonical archive row; no output was written")

        quotes = records.filter(F.col("status") == "LIVE")
        # Distinct source/carrier coverage is shown alongside every median.
        daily = (quotes.groupBy("observed_date", "route", "horizon_days")
            .agg(F.count("*").alias("quote_count"),
                 F.countDistinct("source_id").alias("source_count"),
                 F.countDistinct("airline").alias("airline_count"),
                 F.expr("median(total_fare)").alias("median_fare_inr")))
        status = (records.groupBy("observed_date", "route", "horizon_days", "status")
            .agg(F.count("*").alias("observation_count")))

        output_dir.mkdir(parents=True)
        records.drop("observed_at").write.mode("errorifexists").partitionBy(
            "observed_date", "horizon_days"
        ).parquet(str(output_dir / "observations"))
        daily.write.mode("errorifexists").parquet(str(output_dir / "daily_fares"))
        status.write.mode("errorifexists").parquet(str(output_dir / "status_counts"))
        print(f"Wrote analytics from {len(paths)} archives to {output_dir}")
    finally:
        spark.stop()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive-dir", type=Path, default=Path("data/live-archive"))
    parser.add_argument("--output-dir", type=Path, default=Path("data/spark-analytics"))
    args = parser.parse_args()
    build_analytics(args.archive_dir, args.output_dir)


if __name__ == "__main__":
    main()
