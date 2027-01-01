# 11. External consumer gateway availability

External consumer gateway operations are **not implemented**. Group 9's published API does
not currently provide hotel, restaurant, taxi, or external-tour search, reservation, order,
booking, or history services.

Do not integrate against assumed gateway paths or treat provider examples as working
services. Any future gateway contract must be published after the participating groups
agree on endpoint paths, request and response fields, authentication, and error behavior.

The provider API for Group 9's own users, places, tour plans, schedules, and bookings is
documented in the [endpoint reference](endpoints.md).
