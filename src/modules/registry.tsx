import type { ComponentType, ReactNode } from "react";
import {
  Activity, Archive, Brush, CloudSun, Cpu, FileImage, FolderTree, HardDrive, Image, Images, Layers, Newspaper,
  NotebookPen, Palette, QrCode, ScanSearch, Camera, SlidersHorizontal, Video, Clapperboard, Wand2, Settings, Home, MonitorCog,
} from "lucide-react";
import { ImageWorkbench } from "./ImageWorkbench";
import Painting from "./Painting";
import VideoStudio from "./VideoStudio";
import Converter from "./Converter";
import LutManager from "./LutManager";
import PaletteGen from "./Palette";
import Metadata from "./Metadata";
import FileOrganizer from "./FileOrganizer";
import Compression from "./Compression";
import Notes from "./Notes";
import QrCodeTool from "./QrCode";
import Screenshot from "./Screenshot";
import Weather from "./Weather";
import News from "./News";
import StorageAnalyzer from "./StorageAnalyzer";
import Analytics from "./Analytics";
import SystemInfo from "./SystemInfo";
import SettingsPage from "./SettingsPage";
import HomePage from "./HomePage";
import WindowsEdition from "./WindowsEdition";

export interface ModuleDef {
  id: string;
  name: string;
  group: string;
  desc: string;
  icon: ReactNode;
  component: ComponentType;
  full?: boolean; // fills viewport height (editors)
  online?: boolean;
}

const I = (C: typeof Image) => <C size={17} />;

export const MODULES: ModuleDef[] = [
  { id: "photo", name: "Photo Editor", group: "Create", desc: "Tone, colour, effects, crop and full-resolution export.", icon: I(Image), component: () => <ImageWorkbench mode="photo" />, full: true },
  { id: "grade", name: "Color Grading", group: "Create", desc: "Lift/gamma/gain, LUTs and .cube LUT export.", icon: I(SlidersHorizontal), component: () => <ImageWorkbench mode="grade" />, full: true },
  { id: "paint", name: "Painting Studio", group: "Create", desc: "Layers, pressure-sensitive brushes, project files.", icon: I(Brush), component: Painting, full: true },
  { id: "video", name: "Video Editor", group: "Create", desc: "Trim, speed, titles, fades and export.", icon: I(Clapperboard), component: () => <VideoStudio />, full: true },
  { id: "vgrade", name: "Video Color Grading", group: "Create", desc: "Grade footage with live preview and looks.", icon: I(Video), component: () => <VideoStudio grading />, full: true },
  { id: "convert", name: "Image Converter", group: "Files & Media", desc: "PNG, JPEG and WebP conversion.", icon: I(FileImage), component: () => <Converter /> },
  { id: "batch", name: "Batch Processor", group: "Files & Media", desc: "Resize, watermark and convert in bulk.", icon: I(Images), component: () => <Converter batch /> },
  { id: "lut", name: "LUT Manager", group: "Files & Media", desc: "Import, preview and generate .cube LUTs.", icon: I(Layers), component: LutManager },
  { id: "palette", name: "Palette Generator", group: "Files & Media", desc: "Harmonies and colours extracted from images.", icon: I(Palette), component: PaletteGen },
  { id: "meta", name: "Metadata Viewer", group: "Files & Media", desc: "File properties and EXIF data.", icon: I(ScanSearch), component: Metadata },
  { id: "organize", name: "File Organizer", group: "Files & Media", desc: "Sort a folder into type-based sub-folders.", icon: I(FolderTree), component: FileOrganizer },
  { id: "zip", name: "File Compression", group: "Files & Media", desc: "Create and extract ZIP archives.", icon: I(Archive), component: Compression },
  { id: "notes", name: "Local Notes", group: "Utilities", desc: "Private notes with search and export.", icon: I(NotebookPen), component: Notes, full: true },
  { id: "qr", name: "QR Generator", group: "Utilities", desc: "Text, URL and Wi-Fi QR codes (PNG/SVG).", icon: I(QrCode), component: QrCodeTool },
  { id: "shot", name: "Screenshot Tool", group: "Utilities", desc: "Capture the screen, crop, copy or save.", icon: I(Camera), component: Screenshot },
  { id: "storage", name: "Storage Analyzer", group: "System", desc: "See what uses your disk space.", icon: I(HardDrive), component: StorageAnalyzer },
  { id: "analytics", name: "Activity Analytics", group: "System", desc: "Local-only usage statistics.", icon: I(Activity), component: Analytics },
  { id: "sysinfo", name: "System Information", group: "System", desc: "CPU, GPU, memory, network, display.", icon: I(Cpu), component: SystemInfo },
  { id: "weather", name: "Weather Dashboard", group: "Online", desc: "Live forecast with offline cache.", icon: I(CloudSun), component: Weather, online: true },
  { id: "news", name: "News Reader", group: "Online", desc: "Headlines with offline cache.", icon: I(Newspaper), component: News, online: true },
];

export const SYSTEM_PAGES: ModuleDef[] = [
  { id: "home", name: "Home", group: "", desc: "", icon: <Home size={17} />, component: HomePage },
  { id: "windows", name: "Windows Edition", group: "", desc: "", icon: <MonitorCog size={17} />, component: WindowsEdition },
  { id: "settings", name: "Settings", group: "", desc: "", icon: <Settings size={17} />, component: SettingsPage },
];

export const ALL = [...SYSTEM_PAGES, ...MODULES];
export const GROUPS = ["Create", "Files & Media", "Utilities", "System", "Online"];
export const WandIcon = Wand2;
