<?php

declare(strict_types=1);

require_once __DIR__ . DIRECTORY_SEPARATOR . 'database.php';

return [
    'timeout_seconds' => (int) envValue('EXTERNAL_REQUEST_TIMEOUT_SECONDS', 10),
    'hotel' => [
        'adapter' => 'HotelMockAdapter',
        'base_url' => (string) envValue('HOTEL_PROVIDER_URL', 'http://127.0.0.1:8081/mock/hotels'),
        'contract_status' => 'Mock',
    ],
    'restaurant' => [
        'adapter' => 'RestaurantMockAdapter',
        'base_url' => (string) envValue('RESTAURANT_PROVIDER_URL', 'http://127.0.0.1:8081/mock/restaurants'),
        'contract_status' => 'Mock',
    ],
    'taxi' => [
        'adapter' => 'TaxiMockAdapter',
        'base_url' => (string) envValue('TAXI_PROVIDER_URL', 'http://127.0.0.1:8081/mock/taxis'),
        'contract_status' => 'Mock',
    ],
    'tour' => [
        'adapter' => 'TourMockAdapter',
        'base_url' => (string) envValue('TOUR_PROVIDER_URL', 'http://127.0.0.1:8081/mock/tours'),
        'contract_status' => 'Mock',
    ],
];
