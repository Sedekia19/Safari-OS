# Demonstration data

The executable seed is `services/api/app/seed.py`. From that directory, run `python -m app.seed`. API startup also invokes this idempotent seed in demo mode.

Providers are fictional businesses, with separate services, prices, capacity, availability windows, and geographic coordinates in Zanzibar, Dar es Salaam, Arusha, and Moshi. They are marked `is_demo`. Seed phone numbers are fictional and must never be used for real telecom tests. Configure consented recipients through the guarded provider contact endpoint before enabling Africa’s Talking network mode.

The seed does not invent payment receipts, booking confirmations, or historical business revenue. The demonstrated workflow creates its own durable event history.
