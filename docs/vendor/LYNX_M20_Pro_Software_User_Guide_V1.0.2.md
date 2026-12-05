Software User Guide

Version: V1.0.2-0

Content

1 Overall Architecture

2 Remote Login

2.1 SSH Connection

2.2 VNC Connection

3 Mapping and Navigation

3.1 Mapping Steps

3.2 Mapping

3.3 Map Folder and Map Package

3.4 View Point Cloud Map

3.5 Modification of Grid Map

3.6 Map Package Operations

3.7 Localization Initialization

3.8 Navigation

3.9 Conversion Between Map Coordinate System and Pixel Coordinate System

Appendix 1: Obtaining Camera Video Stream

---

[Mandatory] Please use the Lynx M20 Pro robot to perform the operations in this guide. The Lynx M20 robot does not support the operations described in this guide.

# 1 Overall Architecture

The Lynx M20 Pro is equipped with three onboard hosts: the Motion Host AOS, the Navigation Host NOS, and the General Host GOS:

1.

Motion Host AOS – Responsible for motion control, system monitoring, device management, and other core platform functions;

2.

Navigation Host NOS – Responsible for perception-related tasks such as mapping, localization and navigation, obstacle avoidance, and autonomous charging;

3.

General Host GOS – Deploys a basic image system that allows users to develop applications on the general host.

The network architecture between the hosts is shown in the figure below. For more details, please refer to the

Hardware Parameters

.

AOS Motion Host

[Not supported by viewer]

NOS Navigation Host

[Not supported by viewer]

GOS General Host

[Not supported by viewer]

Switch

[Not supported by viewer]

Switch

[Not supported by viewer]

GMAC0(10.21.33.103)

[Not supported by viewer]

USB(10.21.31.103)

[Not supported by viewer]

GMAC0(10.21.33.106)

[Not supported by viewer]

GMAC1(10.21.31.106)

[Not supported by viewer]

GMAC0(10.21.31.104)

[Not supported by viewer]

USB

[Not supported by viewer]

**WiFi**

[Not supported by viewer]

10.21.41.1/24

[Not supported by viewer]

②Ethernet

[Not supported by viewer]

①USB3.0

[Not supported by viewer]

③④⑤⑥
Ethernet

[Not supported by viewer]

GMAC1(10.21.31.104)

[Not supported by viewer]

---

# 2 Remote Login

You can download and install [MobaXterm](https://mobaxterm.mobatek.net/download-home-edition.html)(or other terminal tools) on your own computers to remotely access each host of the robot via SSH, VNC, or other methods.

Before establishing a remote connection, the development host must be connected to the robot via Wi-Fi or Ethernet.

Initial WiFi name: CA9B\_NO.XXX\_5G (XXX is the specific robot serial number)

Initial WiFi password: 12345678

## 2.1 SSH Connection

Both the Navigation Host NOS and the General Host GOS support SSH connection access. The address [hostname\_ip]，username [user], and password for each host are shown in the table below:

|  |  |  |  |
| --- | --- | --- | --- |
| Host | [hostname\_ip] | [user] | Password |
| Navigation Host NOS | 10.21.31.106 | user | ' (a single quote) |
| General Host GOS | 10.21.31.104 | user | ' (a single quote) |

1.

Connect the robot through Wi-Fi.

2.

Open MobaXterm (or other terminal tools), and click the [Start local terminal] button.

[figure]

3.

You can run the commandssh [user]@[hostname\_ip] in MobaXterm (or other terminal tools) to connect to the corresponding host. For example, to establish an SSH connection to the Navigation Host, execute the command shown in the figure below and enter the password ' （a single quote） according to the prompt.

[figure]

## 2.2 VNC Connection

Both the Navigation Host NOS and the General Host GOS support VNC remote desktop access.

|  |  |  |  |
| --- | --- | --- | --- |
| Host | Host Address | VNC Connection Password | Desktop Lock Screen Password |
| Navigation Host NOS | 10.21.31.106 | ' (a single quote) | ' (a single quote) |
| General Host GOS | 10.21.31.104 | ' (a single quote) | ' (a single quote) |

1.

Before establishing a VNC connection, connect to the robot via SSH and run the following command to enable the VNC function:

x11vnc -display :0 -forever -shared -noxdamage

2.

Configure VNC access in MobaXterm: [figure]

a.

Click Session

b.

Select VNC

c.

Enter the hostname or IP address of the host to connect to [hostname\_ip]

d.

Click OK

3.

Enter the password ' (a single quote), then you can remotely access the navigation host desktop.

---

# 3 Mapping and Navigation

Mapping refers to the process where the robot, during movement, continuously collects environmental data using sensors such as LiDAR, determines its current pose, and constructs a map of the surrounding environment. The generated map can take various forms, such as point clouds or grids, and will be used by downstream modules like localization and path planning.

Currently, the mapping function only supports constructing point cloud and grid maps for small areas (50m × 50m).

## 3.1 Mapping Steps

You need to plan the robot's mapping route in advance to ensure that the route:

1.

Forms loops, i.e., repeatedly visits areas that have already been scanned during the mapping process, forming intersections or overlapping sections with historical trajectories;

2.

Prioritizes smaller loops first, followed by larger loops;

3.

Covers the entire task area.

|  |  |
| --- | --- |
| [figure] | [figure] |
| Recommended route  The routes intersect and form loops,  covering all areas. | Not recommended route  The route does not intersect, loop back,  or cover all areas. |

## 3.2 Mapping

[Notes] Avoid having many people walking back and forth or large temporary objects in the mapping area during the mapping process.

[Notes] Do not obstruct the LiDAR during mapping, as this may cause the mapping to fail.

[Notes] Clear any debris along the planned mapping route in advance and make sure all doors within the task area are open.

1.

Ensure the robot is standing still before starting the mapping program;

2.

Connect to the Navigation Host NOS via SSH (or open the terminal via the VNC remote desktop of the navigation host NOS), then select and enter the corresponding mapping start command as needed:

a.

The default mapping command uses the small-area mapping mode. The map is named "map-[date]-[time]" by default. RViz is enabled by default during the mapping process. After mapping is complete, the map is activated by default for use in positioning and navigation:

sudo drmap mapping

b.

If you need to specify a map name, use the -n option followed by the desired map name:

sudo drmap mapping -n xxx # using the -n parameter to specify the map name as xxx

c.

If you do not want to enable RViz during the mapping process, you can use the -s command:

sudo drmap mapping -s

d.

If you do not want to activate the map immediately after mapping is completed, you can use the -b option:

sudo drmap mapping -b

3.

Wait for about 3 to 5 seconds. When the prompt "正在建图，Building map" appears as shown in the figure below, it indicates that the mapping program has successfully started and initialized, and the mapping process has begun:

[figure]

4.

Remotely control the robot to walk smoothly along the planned mapping route. Please avoid sudden acceleration or deceleration, sharp turns, or abrupt movements.

5.

After completing the entire route, open the terminal and enter the command sudo drmap stop\_mapping to stop the mapping program and begin subsequent processing. Once the terminal displays a message indicating the mapping has ended, you can safely close the terminal.

[figure]

[Notes] If stuttering occurs during the map-finishing process, you may run the sudo drmap stop\_mapping command several more times to ensure the mapping program fully closes, allowing subsequent processing steps to proceed normally.

## 3.3 Map Folder and Map Package

Each map package generated during map creation is stored in a separate folder named [specified name]-[date]-[time]. All map packages are stored uniformly in the map folder /var/opt/robot/data/maps.

The map folder contains a soft link named active, which points to the map package that is currently active, i.e., the map package that will be used for positioning, navigation, and planning. Only one map package can be active at a time.

[Notes] Each map package contains all the necessary data. Please refer to "3.4 Map Package Operations" section and use the drmap command to perform operations such as transferring, backing up, or replacing the entire map package. Do not modify or replace individual files within the map package separately.

## 3.4 View Point Cloud Map

Open the terminal and enter the following commands to open PCD viewer to view the created 3D point cloud map:

cd /var/opt/robot/data/maps/XXXX-XX-XXXXX

#XXXX-XX-XXXXX refers to the folder containing the point cloud map to be viewed

pcl\_viewer full\_cloud.pcd

PCD viewer is as shown in the figure below.

[figure]

Basic operations of PCD viewer:

1.

Scroll up or down to control the zoom of the point cloud model.

2.

Drag the left button to control the rotation of the point cloud model.

3.

Drag the pulley to control the translation of the point cloud model.

4.

Use the numeric keys (1-5) to select the display mode of the point cloud model.

## 3.5 Modification of Grid Map

If the grid-based map does not fully match the actual environment, or it needs to manually define the passable areas, you can use GNU Image Manipulation Program to modify the .pgm file:

1.

Transfer the `.pgm` file that needs to be modified from the M20 navigation host (NOS) to the developer's development host.

2.

Download and install [GIMP](https://www.gimp.org/downloads/) on the developer's development host.

3.

Right-click the `.pgm` file transferred to the development host, select Open with Other Application, then select GNU Image Manipulation Program, and click Select.

[figure] [figure]

[figure]

a.

If the toolbars of GNU Image Manipulation Program are not displayed, click Tab key to display them.

b.

The toolbars provide the tools of foreground color and background color, foreground color sets the color of the Brush tool, and background color sets the color of the Eraser tool. In the grid-based map, the black area represents the obstacle, that is, the impassable area. The white area represents the passable area, and the gray area represents the unknown area. You can use the Brush tool or the Eraser tool to add or erase the black areas. Press and hold the Shift key, then left-click to draw the straight line, or press and hold the Ctrl key, then left-click to suck up the color.

4.

After the modification, select File - Overwrite occ\_grid.pgm in the upper menu bar to overwrite the original file (do not choose File - Save to save the file). When the software is closed, the save prompt will pop up again. At this time, just click Discard Changes.

[figure]

[Notes] If there are multiple grid maps, their filenames follow the format `occ_grid_XXX.pgm` (where `XXX` is the map number), for example: `occ_grid_3.pgm`. Please modify and save each grid map sequentially.

5.

Transfer the modified `.pgm` file back to the corresponding directory of the original `.pgm` file on the Lynx M20 navigation host (NOS), and overwrite the existing `.pgm` file.

## 3.6 Map Package Operations

You can execute drmap commands in the terminal to perform operations such as packaging, backing up, and reusing map packages. Command input supports TAB completion, and you can also use the -h option with commands to view basic usage instructions.

1.

Compression and Packaging: Compress the current map package into a ZIP file and back it up to the /home/user/Downloads folder.

drmap pack

2.

Decompress: Unzip the compressed map package to the `/var/opt/robot/data/maps path`.

drmap unpack [path\_to\_map\_package] # [path\_to\_map\_package] refers to the file path of the map ZIP package to be decompressed.

3.

Activate: Activate the map for localization and navigation (Maps are stored by default in the `/var/opt/robot/data/maps` directory, a reboot is required for the activation to take effect)

sudo drmap apply [path\_to\_map\_folder] # [path\_to\_map\_folder] refers to the folder path of the map package to be activated.

## 3.7 Localization Initialization

Localization Initialization refers to the process of verifying and recalibrating the robot's position before navigation or after an unexpected loss of localization, ensuring that the robot's positioning is accurate.

1.

Open the terminal and run the following command to open RViz:

su

source /opt/ros/foxy/setup.bash

export XAUTHORITY=/home/user/.Xauthority

rviz2

2.

Click “File-Open Config” in the upper left corner, select the RViz configuration file localization.rviz in the /opt/robot/share/localization/conf path in the pop-up window to load the data required for localization:

[figure]

3.

Check whether the real-time point cloud aligns with the map. If they do not align (as shown in the figure below), proceed to the next step to initialize the robot's localization.

[figure]

4.

Initialize or reset robot positioning:

[figure]

a.

Click [2D Pose Estimate] in the top toolbar.

b.

Identify the robot's actual position and orientation. Move the mouse to the corresponding location on the map, hold down the left mouse button, drag to draw an arrow indicating the actual orientation, then release the left mouse button.

c.

If localization initialization is successful, the real-time point cloud will align with the map, as shown in the figure; if localization initialization fails, simply restart from step 1.

## 3.8 Navigation

You can issue navigation tasks and obtain execution status through the relevant interfaces provided in the

Software Development Guide

.

## 3.9 Conversion Between Map Coordinate System and Pixel Coordinate System

|  |  |
| --- | --- |
| [figure] | [figure] |
| Map Coordinate System | Pixel Coordinate System |

The configuration file occ\_grid.yaml within the map package contains map image information. You can use this file to convert coordinate data between the map coordinate system and the pixel coordinate system:

image: /var/opt/robot/data/maps//map-20250802-151130/occ\_grid.pgm

resolution: 0.1 # Represents the physical length of a single pixel in the map image within the actual mapRes(m)

origin: [-8.6, -11.2, 0.0] # The first two parameters represent the coordinates of the bottom-left corner of the map image in the map coordinate system [X0,Y0](m)

negate: 0

occupied\_thresh: 0.65

free\_thresh: 0.196

The conversion formulas for the robot's position coordinates between the map coordinate system and the pixel coordinate system are as follows:
{xp=Pos⁡X−X0Res⁡yp=H−Pos⁡Y−Y0Res⁡ ( xp,yp are rounded down) \left\{\begin{array}{l}x\_{p}=\frac{\operatorname{Pos} X-X 0}{\operatorname{Res}}
\\
\\y\_{p}=H-\frac{\operatorname{Pos} Y-Y 0}{\operatorname{Res}}\end{array} \text { ( } x\_{p}, y\_{p}\right. \text { are rounded down) }⎩⎨⎧​xp​=ResPosX−X0​yp​=H−ResPosY−Y0​​ ( xp​,yp​ are rounded down)

The parameters involved in the formulas are as follows:

|  |  |
| --- | --- |
| Parameter Name | Meaning |
|  (Pos⁡X,Pos⁡Y)(\operatorname{Pos} X , \operatorname{Pos} Y)(PosX,PosY)  | Coordinates in the map coordinate system |
|  (xp,yp)(x\_{p},y\_{p})(xp​,yp​)  | Coordinates in the pixel coordinate system |
|  ResResRes  | Physical length represented by one pixel in the map image (m) |
|  (X0,Y0)(X0,Y0)(X0,Y0)  | Coordinates of the bottom-left corner of the map image in the map coordinate system (m) |
|  HHH  | Height of the map image in pixels  (can be obtained from the file properties) |

---

# Appendix 1: Obtaining Camera Video Stream

The front and rear wide-angle cameras of the Lynx M20 use the RTSP protocol for streaming. The RTSP addresses are as follows:

|  |  |
| --- | --- |
| Camera Position | RTSP Address |
| Front Wide-angle Camera | rtsp://10.21.31.103:8554/video1 |
| Rear Wide-angle Camera | rtsp://10.21.31.103:8554/video2 |

Developers can pull the RTSP video streams of the front and rear wide-angle cameras using the above addresses.

Outline

Software User Guide

1 Overall Architecture

2 Remote Login

2.1 SSH Connection

2.2 VNC Connection

3 Mapping and Navigation

3.1 Mapping Steps

3.2 Mapping

3.3 Map Folder and Map Package

3.4 View Point Cloud Map

3.5 Modification of Grid Map

3.6 Map Package Operations

3.7 Localization Initialization

3.8 Navigation

3.9 Conversion Between Map Coordinate System and Pixel Coordinate System

Appendix 1: Obtaining Camera Video Stream

