import numpy as np
from PIL import Image, ImageFilter

def weather_mazda():
    src_path = 'C:/Users/h4rea/.gemini/antigravity/brain/5f968a94-8ada-43f8-91be-98aa3b35a66d/.user_uploaded/media_1793509265219_cd2e0679.jpg'
    img = Image.open(src_path).convert('RGB')
    arr = np.array(img, dtype=np.float32)

    r = arr[:, :, 0]
    g = arr[:, :, 1]
    b = arr[:, :, 2]

    # Detect the bright red paint of the Mazda
    red_mask = (r > 110) & ((r - g) > 35) & ((r - b) > 35)
    not_white_or_yellow = (g < 140) & (b < 125)
    car_red_mask = red_mask & not_white_or_yellow

    # Generate synthetic noise for oxidation and weathering
    h, w = r.shape
    np.random.seed(42)
    noise_raw = np.random.randint(0, 256, (h, w), dtype=np.uint8)
    noise_img = Image.fromarray(noise_raw, mode='L')
    noise_smooth = np.array(noise_img.filter(ImageFilter.GaussianBlur(radius=12)), dtype=np.float32) / 255.0
    noise_fine = np.array(noise_img.filter(ImageFilter.GaussianBlur(radius=2)), dtype=np.float32) / 255.0

    y_coords, x_coords = np.mgrid[0:h, 0:w]
    # Hood and top surfaces get strongest fade (y < 650)
    top_weight = np.clip((650 - y_coords) / 380.0, 0.15, 1.0)

    # Calculate bleached red color:
    # Clearcoat failure + heavy oxidation: red paint turns into chalky pink/pale salmon with white blotches
    bleach_intensity = 0.5 * top_weight + 0.35 * noise_smooth + 0.15 * noise_fine
    bleach_intensity = np.clip(bleach_intensity, 0.0, 1.0)

    # Pale oxidized red: desaturate R, boost G & B significantly
    r_faded = r * (0.82 + 0.18 * (1.0 - bleach_intensity))
    g_faded = g + bleach_intensity * 95.0
    b_faded = b + bleach_intensity * 85.0

    # Severe clearcoat failure spots on hood (blotchy chalky matte white/pink patches)
    clearcoat_fail = car_red_mask & (y_coords > 320) & (y_coords < 560) & (noise_smooth > 0.55)
    r_faded = np.where(clearcoat_fail, np.minimum(255.0, r_faded + 50.0), r_faded)
    g_faded = np.where(clearcoat_fail, np.minimum(255.0, g_faded + 65.0), g_faded)
    b_faded = np.where(clearcoat_fail, np.minimum(255.0, b_faded + 60.0), b_faded)

    # Rust spots on lower edges, wheel arches and hood seam
    rust_mask = car_red_mask & (noise_fine > 0.58) & ((y_coords > 480) | ((y_coords > 350) & (noise_fine > 0.65)))
    r_faded = np.where(rust_mask, 140.0 + noise_fine * 20.0, r_faded)
    g_faded = np.where(rust_mask, 70.0 + noise_fine * 15.0, g_faded)
    b_faded = np.where(rust_mask, 40.0 + noise_fine * 10.0, b_faded)

    # Compose final image
    new_arr = arr.copy()
    new_arr[:, :, 0] = np.where(car_red_mask, np.clip(r_faded, 0, 255), r)
    new_arr[:, :, 1] = np.where(car_red_mask, np.clip(g_faded, 0, 255), g)
    new_arr[:, :, 2] = np.where(car_red_mask, np.clip(b_faded, 0, 255), b)

    out_img = Image.fromarray(new_arr.astype(np.uint8))
    out_path = 'scratch/mazda_323f_rhd_heavily_weathered.png'
    out_img.save(out_path, quality=95)
    print(f'Successfully generated heavily weathered RHD Mazda image: {out_path}')

if __name__ == '__main__':
    weather_mazda()
