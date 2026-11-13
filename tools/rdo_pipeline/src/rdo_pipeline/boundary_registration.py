"""Affine image registration with independent, explicitly measured controls."""
import math


def transform_point(matrix, point):
    return [sum(row[i] * [*point, 1][i] for i in range(3)) for row in matrix]


def _solve(matrix, vector):
    rows = [[*row, value] for row, value in zip(matrix, vector)]
    for col in range(3):
        pivot = max(range(col, 3), key=lambda i: abs(rows[i][col]))
        rows[col], rows[pivot] = rows[pivot], rows[col]
        factor = rows[col][col]
        if abs(factor) < 1e-9:
            raise ValueError("Landmark anchors are collinear")
        rows[col] = [v / factor for v in rows[col]]
        for i in range(3):
            if i != col:
                factor = rows[i][col]
                rows[i] = [v - factor * p for v, p in zip(rows[i], rows[col])]
    return [row[3] for row in rows]


def fit_registration(anchors, controls, max_error):
    if len(anchors) < 3:
        raise ValueError("At least three non-collinear anchors required")
    if not controls:
        raise ValueError("At least one independent control required")
    if not math.isfinite(max_error) or max_error <= 0:
        raise ValueError("Positive finite residual threshold required")
    for item in [*anchors, *controls]:
        if len(item['pixel']) != 2 or len(item['world']) != 2 or not all(
            math.isfinite(v) for v in [*item['pixel'], *item['world']]
        ):
            raise ValueError("Coordinates must be finite pairs")
    rows = [[*item['pixel'], 1] for item in anchors]
    normal = [[sum(r[i] * r[j] for r in rows) for j in range(3)] for i in range(3)]
    matrix = [_solve(normal, [sum(r[i] * a['world'][axis] for r, a in zip(rows, anchors)) for i in range(3)]) for axis in range(2)]
    residuals = lambda points: [math.dist(transform_point(matrix, a['pixel']), a['world']) for a in points]
    fit, check = residuals(anchors), residuals(controls)
    if max([*fit, *check]) > max_error:
        raise ValueError(f"Registration residual exceeds {max_error} metres: fit={fit}, controls={check}")
    return {'matrix': matrix, 'fitErrorsMetres': fit, 'controlErrorsMetres': check,
            'fitRmsErrorMetres': math.sqrt(sum(v*v for v in fit)/len(fit)),
            'controlMaxErrorMetres': max(check), 'thresholdMetres': max_error}
