import pytest

from rdo_pipeline.boundary_registration import fit_registration, transform_point


def anchors(points):
    return [{"pixel": [x, y], "world": [2*x+3*y-20, -x+4*y+10]} for x, y in points]


def test_recovers_affine_and_checks_independent_controls():
    result = fit_registration(anchors([(0, 0), (10, 0), (0, 10), (10, 10)]), anchors([(3, 7), (8, 2)]), 0.01)
    assert transform_point(result["matrix"], [5, 4]) == pytest.approx([2, 21])
    assert result["controlMaxErrorMetres"] < 1e-10


def test_rejects_collinear_anchors_and_unverified_fit():
    with pytest.raises(ValueError, match="collinear"):
        fit_registration(anchors([(0, 0), (1, 1), (2, 2)]), anchors([(0, 1)]), 1)
    with pytest.raises(ValueError, match="independent"):
        fit_registration(anchors([(0, 0), (10, 0), (0, 10)]), [], 1)


def test_rejects_inconsistent_independent_landmark_and_nonfinite():
    controls = anchors([(3, 7)])
    controls[0]["world"][0] += 8
    with pytest.raises(ValueError, match="residual"):
        fit_registration(anchors([(0, 0), (10, 0), (0, 10)]), controls, 2)
    with pytest.raises(ValueError, match="finite"):
        fit_registration(anchors([(0, 0), (10, 0), (0, float('nan'))]), anchors([(0, 1)]), 1)
